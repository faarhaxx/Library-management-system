from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import Librarian, Student, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('username', 'email', 'first_name', 'last_name', 'role', 'is_active')
    list_filter = ('role', 'is_active', 'is_staff')
    fieldsets = BaseUserAdmin.fieldsets + (
        ('Library Role & Contact', {'fields': ('role', 'phone', 'address')}),
    )


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ('student_id', 'user', 'department', 'year_of_study', 'is_active_member')
    search_fields = ('student_id', 'user__username', 'user__email', 'user__first_name', 'user__last_name')
    list_filter = ('department', 'year_of_study', 'is_active_member')


@admin.register(Librarian)
class LibrarianAdmin(admin.ModelAdmin):
    list_display = ('employee_id', 'user', 'department', 'shift', 'is_active_staff')
    search_fields = ('employee_id', 'user__username', 'user__email', 'user__first_name', 'user__last_name')
    list_filter = ('shift', 'is_active_staff')
