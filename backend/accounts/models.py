import uuid
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    """Custom user model supporting Admin, Librarian, and Student roles."""

    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        LIBRARIAN = 'LIBRARIAN', 'Librarian'
        STUDENT = 'STUDENT', 'Student'

    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STUDENT,
        db_index=True,
    )
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if self.is_superuser and self.role != self.Role.ADMIN:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

    @property
    def full_name(self) -> str:
        name = f'{self.first_name} {self.last_name}'.strip()
        return name or self.username

    def __str__(self) -> str:
        return f'{self.full_name} ({self.role})'


class Student(models.Model):
    """Student profile linked to a User account."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='student_profile',
    )
    student_id = models.CharField(max_length=30, unique=True, blank=True)
    department = models.CharField(max_length=120, blank=True)
    year_of_study = models.PositiveSmallIntegerField(
        default=1,
        validators=[MinValueValidator(1), MaxValueValidator(8)],
    )
    date_of_birth = models.DateField(null=True, blank=True)
    enrollment_date = models.DateField(default=timezone.localdate)
    max_books_allowed = models.PositiveSmallIntegerField(
        default=5,
        validators=[MinValueValidator(1), MaxValueValidator(20)],
    )
    is_active_member = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.student_id:
            year = timezone.localdate().year
            self.student_id = f'STU-{year}-{uuid.uuid4().hex[:6].upper()}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.student_id} - {self.user.full_name}'


class Librarian(models.Model):
    """Librarian staff profile linked to a User account."""

    class Shift(models.TextChoices):
        MORNING = 'MORNING', 'Morning (08:00 - 14:00)'
        AFTERNOON = 'AFTERNOON', 'Afternoon (14:00 - 20:00)'
        FULL_DAY = 'FULL_DAY', 'Full Day (09:00 - 17:00)'

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='librarian_profile',
    )
    employee_id = models.CharField(max_length=30, unique=True, blank=True)
    department = models.CharField(max_length=120, default='General Circulation')
    shift = models.CharField(
        max_length=20,
        choices=Shift.choices,
        default=Shift.FULL_DAY,
    )
    hire_date = models.DateField(default=timezone.localdate)
    is_active_staff = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.employee_id:
            year = timezone.localdate().year
            self.employee_id = f'LIB-{year}-{uuid.uuid4().hex[:6].upper()}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.employee_id} - {self.user.full_name}'
