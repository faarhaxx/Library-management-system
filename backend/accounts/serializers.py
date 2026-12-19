from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Librarian, Student, User


class StudentBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Student
        fields = [
            'id',
            'student_id',
            'department',
            'year_of_study',
            'date_of_birth',
            'enrollment_date',
            'max_books_allowed',
            'is_active_member',
        ]


class LibrarianBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Librarian
        fields = [
            'id',
            'employee_id',
            'department',
            'shift',
            'hire_date',
            'is_active_staff',
        ]


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()
    student_profile = StudentBriefSerializer(read_only=True)
    librarian_profile = LibrarianBriefSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'role',
            'phone',
            'address',
            'is_active',
            'created_at',
            'student_profile',
            'librarian_profile',
        ]
        read_only_fields = ['id', 'role', 'created_at']


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """JWT login serializer allowing login by username or email and returning user profile."""

    def validate(self, attrs):
        username_or_email = attrs.get(self.username_field, '')
        if '@' in username_or_email:
            matched_user = User.objects.filter(email__iexact=username_or_email).first()
            if matched_user:
                attrs[self.username_field] = matched_user.username

        data = super().validate(attrs)
        if not self.user.is_active:
            raise serializers.ValidationError('This account has been deactivated.')

        data['user'] = UserSerializer(self.user).data
        return data


class StudentRegistrationSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    department = serializers.CharField(max_length=120, required=False, allow_blank=True)
    year_of_study = serializers.IntegerField(min_value=1, max_value=8, default=1)
    student_id = serializers.CharField(max_length=30, required=False, allow_blank=True)

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('Username is already taken.')
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value.lower()

    def validate_student_id(self, value):
        if value and Student.objects.filter(student_id__iexact=value).exists():
            raise serializers.ValidationError('Student ID is already registered.')
        return value

    def validate(self, attrs):
        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        validate_password(attrs['password'])
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop('confirm_password')
        password = validated_data.pop('password')
        department = validated_data.pop('department', '')
        year_of_study = validated_data.pop('year_of_study', 1)
        student_id = validated_data.pop('student_id', '')

        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=password,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            phone=validated_data.get('phone', ''),
            address=validated_data.get('address', ''),
            role=User.Role.STUDENT,
        )
        Student.objects.create(
            user=user,
            student_id=student_id,
            department=department,
            year_of_study=year_of_study,
        )
        return user


class ProfileUpdateSerializer(serializers.ModelSerializer):
    department = serializers.CharField(max_length=120, required=False, allow_blank=True)
    year_of_study = serializers.IntegerField(min_value=1, max_value=8, required=False)

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone', 'address', 'department', 'year_of_study']

    def validate_email(self, value):
        user = self.instance
        if User.objects.filter(email__iexact=value).exclude(pk=user.pk).exists():
            raise serializers.ValidationError('Email is already in use.')
        return value.lower()

    @transaction.atomic
    def update(self, instance, validated_data):
        department = validated_data.pop('department', None)
        year_of_study = validated_data.pop('year_of_study', None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if instance.role == User.Role.STUDENT and hasattr(instance, 'student_profile'):
            student = instance.student_profile
            if department is not None:
                student.department = department
            if year_of_study is not None:
                student.year_of_study = year_of_study
            student.save()
        elif instance.role == User.Role.LIBRARIAN and hasattr(instance, 'librarian_profile'):
            if department is not None:
                librarian = instance.librarian_profile
                librarian.department = department
                librarian.save()
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)

    def validate_current_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'New passwords do not match.'})
        validate_password(attrs['new_password'], self.context['request'].user)
        return attrs


class StudentSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    address = serializers.CharField(source='user.address', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)
    active_issues_count = serializers.IntegerField(read_only=True, default=0)
    overdue_issues_count = serializers.IntegerField(read_only=True, default=0)
    unpaid_fines_total = serializers.DecimalField(
        max_digits=8, decimal_places=2, read_only=True, default=0
    )

    class Meta:
        model = Student
        fields = [
            'id',
            'user_id',
            'student_id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'phone',
            'address',
            'department',
            'year_of_study',
            'date_of_birth',
            'enrollment_date',
            'max_books_allowed',
            'is_active_member',
            'is_active',
            'notes',
            'active_issues_count',
            'overdue_issues_count',
            'unpaid_fines_total',
            'created_at',
        ]


class StudentCreateUpdateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8, required=False, allow_blank=True)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    student_id = serializers.CharField(max_length=30, required=False, allow_blank=True)
    department = serializers.CharField(max_length=120, required=False, allow_blank=True)
    year_of_study = serializers.IntegerField(min_value=1, max_value=8, default=1)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    max_books_allowed = serializers.IntegerField(min_value=1, max_value=20, default=5)
    is_active_member = serializers.BooleanField(default=True)
    notes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        instance = self.instance
        email = attrs.get('email', '').lower()
        username = attrs.get('username')
        student_id = attrs.get('student_id')

        user_qs = User.objects.all()
        student_qs = Student.objects.all()
        if instance:
            user_qs = user_qs.exclude(pk=instance.user_id)
            student_qs = student_qs.exclude(pk=instance.pk)
        else:
            if not username:
                raise serializers.ValidationError({'username': 'Username is required.'})
            if not attrs.get('password'):
                raise serializers.ValidationError({'password': 'Password is required.'})
            validate_password(attrs['password'])

        if email and user_qs.filter(email__iexact=email).exists():
            raise serializers.ValidationError({'email': 'Email already exists.'})
        if username and user_qs.filter(username__iexact=username).exists():
            raise serializers.ValidationError({'username': 'Username already exists.'})
        if student_id and student_qs.filter(student_id__iexact=student_id).exists():
            raise serializers.ValidationError({'student_id': 'Student ID already exists.'})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'].lower(),
            password=password,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            phone=validated_data.get('phone', ''),
            address=validated_data.get('address', ''),
            role=User.Role.STUDENT,
        )
        student = Student.objects.create(
            user=user,
            student_id=validated_data.get('student_id', ''),
            department=validated_data.get('department', ''),
            year_of_study=validated_data.get('year_of_study', 1),
            date_of_birth=validated_data.get('date_of_birth'),
            max_books_allowed=validated_data.get('max_books_allowed', 5),
            is_active_member=validated_data.get('is_active_member', True),
            notes=validated_data.get('notes', ''),
        )
        return student

    @transaction.atomic
    def update(self, instance, validated_data):
        user = instance.user
        if 'username' in validated_data:
            user.username = validated_data['username']
        user.email = validated_data['email'].lower()
        user.first_name = validated_data['first_name']
        user.last_name = validated_data['last_name']
        user.phone = validated_data.get('phone', user.phone)
        user.address = validated_data.get('address', user.address)
        user.is_active = validated_data.get('is_active_member', instance.is_active_member)
        if validated_data.get('password'):
            validate_password(validated_data['password'], user)
            user.set_password(validated_data['password'])
        user.save()

        if validated_data.get('student_id'):
            instance.student_id = validated_data['student_id']
        instance.department = validated_data.get('department', instance.department)
        instance.year_of_study = validated_data.get('year_of_study', instance.year_of_study)
        instance.date_of_birth = validated_data.get('date_of_birth', instance.date_of_birth)
        instance.max_books_allowed = validated_data.get('max_books_allowed', instance.max_books_allowed)
        instance.is_active_member = validated_data.get('is_active_member', instance.is_active_member)
        instance.notes = validated_data.get('notes', instance.notes)
        instance.save()
        return instance


class LibrarianSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    address = serializers.CharField(source='user.address', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)

    class Meta:
        model = Librarian
        fields = [
            'id',
            'user_id',
            'employee_id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'phone',
            'address',
            'department',
            'shift',
            'hire_date',
            'is_active_staff',
            'is_active',
            'notes',
            'created_at',
        ]


class LibrarianCreateUpdateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8, required=False, allow_blank=True)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    employee_id = serializers.CharField(max_length=30, required=False, allow_blank=True)
    department = serializers.CharField(max_length=120, default='General Circulation')
    shift = serializers.ChoiceField(choices=Librarian.Shift.choices, default=Librarian.Shift.FULL_DAY)
    hire_date = serializers.DateField(required=False)
    is_active_staff = serializers.BooleanField(default=True)
    notes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        instance = self.instance
        email = attrs.get('email', '').lower()
        username = attrs.get('username')
        employee_id = attrs.get('employee_id')

        user_qs = User.objects.all()
        lib_qs = Librarian.objects.all()
        if instance:
            user_qs = user_qs.exclude(pk=instance.user_id)
            lib_qs = lib_qs.exclude(pk=instance.pk)
        else:
            if not username:
                raise serializers.ValidationError({'username': 'Username is required.'})
            if not attrs.get('password'):
                raise serializers.ValidationError({'password': 'Password is required.'})
            validate_password(attrs['password'])

        if email and user_qs.filter(email__iexact=email).exists():
            raise serializers.ValidationError({'email': 'Email already exists.'})
        if username and user_qs.filter(username__iexact=username).exists():
            raise serializers.ValidationError({'username': 'Username already exists.'})
        if employee_id and lib_qs.filter(employee_id__iexact=employee_id).exists():
            raise serializers.ValidationError({'employee_id': 'Employee ID already exists.'})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'].lower(),
            password=password,
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
            phone=validated_data.get('phone', ''),
            address=validated_data.get('address', ''),
            role=User.Role.LIBRARIAN,
        )
        create_kwargs = {
            'user': user,
            'employee_id': validated_data.get('employee_id', ''),
            'department': validated_data.get('department', 'General Circulation'),
            'shift': validated_data.get('shift', Librarian.Shift.FULL_DAY),
            'is_active_staff': validated_data.get('is_active_staff', True),
            'notes': validated_data.get('notes', ''),
        }
        if 'hire_date' in validated_data:
            create_kwargs['hire_date'] = validated_data['hire_date']
        return Librarian.objects.create(**create_kwargs)

    @transaction.atomic
    def update(self, instance, validated_data):
        user = instance.user
        if 'username' in validated_data:
            user.username = validated_data['username']
        user.email = validated_data['email'].lower()
        user.first_name = validated_data['first_name']
        user.last_name = validated_data['last_name']
        user.phone = validated_data.get('phone', user.phone)
        user.address = validated_data.get('address', user.address)
        user.is_active = validated_data.get('is_active_staff', instance.is_active_staff)
        if validated_data.get('password'):
            validate_password(validated_data['password'], user)
            user.set_password(validated_data['password'])
        user.save()

        if validated_data.get('employee_id'):
            instance.employee_id = validated_data['employee_id']
        instance.department = validated_data.get('department', instance.department)
        instance.shift = validated_data.get('shift', instance.shift)
        if 'hire_date' in validated_data:
            instance.hire_date = validated_data['hire_date']
        instance.is_active_staff = validated_data.get('is_active_staff', instance.is_active_staff)
        instance.notes = validated_data.get('notes', instance.notes)
        instance.save()
        return instance
