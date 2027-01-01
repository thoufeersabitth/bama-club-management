from rest_framework import serializers
from .models import BeltGrading, ExamSchedule, GradingRegistration
from .services import get_exam_form_type
from students.serializers import StudentSerializer

class BeltGradingSerializer(serializers.ModelSerializer):
    student_detail = StudentSerializer(source='student', read_only=True)

    class Meta:
        model = BeltGrading
        fields = '__all__'

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        std_val = data.get('student')
        if std_val:
            from students.models import Student
            std_obj = None
            try:
                std_obj = Student.objects.filter(id=std_val).first()
            except Exception:
                pass
            if not std_obj:
                std_obj = Student.objects.filter(admission_no__iexact=str(std_val)).first()
            if not std_obj:
                std_obj = Student.objects.filter(name__icontains=str(std_val)).first()
            
            if std_obj:
                data['student'] = str(std_obj.id)

        res_val = str(data.get('result', 'Pass')).capitalize()
        if res_val in ['Pass', 'Fail', 'Pending']:
            data['result'] = res_val
        else:
            data['result'] = 'Pass'

        return super().to_internal_value(data)


class ExamScheduleSerializer(serializers.ModelSerializer):
    total_registered = serializers.SerializerMethodField()
    form_type = serializers.SerializerMethodField()

    class Meta:
        model = ExamSchedule
        fields = '__all__'

    def get_total_registered(self, obj):
        if hasattr(obj, 'registrations_count'):
            return obj.registrations_count
        cache_map = self.context.get('exam_counts_map') if isinstance(self.context, dict) else None
        if cache_map is not None:
            return cache_map.get(obj.id, 0)
        return obj.registrations.count()

    def get_form_type(self, obj):
        return get_exam_form_type(obj.target_belt or obj.eligible_belt)


class GradingRegistrationSerializer(serializers.ModelSerializer):
    student_detail = StudentSerializer(source='student', read_only=True)
    exam_schedule_detail = ExamScheduleSerializer(source='exam_schedule', read_only=True)

    class Meta:
        model = GradingRegistration
        fields = '__all__'

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        for p_field in ('phone', 'whatsapp', 'instructor_reference_phone'):
            if data.get(p_field):
                p_str = str(data[p_field]).strip()
                if len(p_str) > 20:
                    digits = ''.join(ch for ch in p_str if ch.isdigit())
                    p_str = digits[-10:] if len(digits) >= 10 else p_str[:20]
                data[p_field] = p_str[:20]
        if data.get('student_name'):
            data['student_name'] = str(data['student_name']).strip()[:255]
        if data.get('branch_name'):
            data['branch_name'] = str(data['branch_name']).strip()[:255]
        for num_field in ('height_cm', 'weight_kg', 'age'):
            if num_field in data and data[num_field] == '':
                data[num_field] = None
        return super().to_internal_value(data)

    def validate(self, attrs):
        # Automatically determine form_type based on target_belt or current_belt if not explicit
        target = attrs.get('target_belt') or attrs.get('current_belt')
        if target:
            attrs['form_type'] = get_exam_form_type(target)
        
        exam_sched = attrs.get('exam_schedule')
        if not attrs.get('exam_fee') and exam_sched:
            attrs['exam_fee'] = exam_sched.exam_fee
        if not attrs.get('applied_fee'):
            attrs['applied_fee'] = attrs.get('exam_fee') or (exam_sched.exam_fee if exam_sched else 1000)

        return attrs
