import io
import textwrap
from datetime import timedelta
from decimal import Decimal

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from accounts.models import Librarian, Student, User
from catalog.models import Author, Book, Category
from circulation.models import BookIssue, BookReturn, Fine, Reservation, Transaction
from circulation.services import issue_book, record_fine_payment, return_book


def generate_cover_image(title: str, author: str, accent_hex: str, isbn: str) -> ContentFile:
    """Generate a crisp, library-styled book cover PNG using Pillow."""
    width, height = 360, 520
    img = Image.new('RGB', (width, height), '#0F2547')
    draw = ImageDraw.Draw(img)

    # Subtle accent band
    draw.rectangle([(0, 0), (24, height)], fill=accent_hex)
    draw.rectangle([(24, 0), (width, 16)], fill=accent_hex)
    draw.rectangle([(48, 56), (width - 36, height - 56)], outline='#2A4B7C', width=2)

    font_lg = ImageFont.load_default(size=24)
    font_sm = ImageFont.load_default(size=15)
    font_xs = ImageFont.load_default(size=12)

    draw.text((54, 78), 'UNIVERSITY LIBRARY', fill='#93C5FD', font=font_xs)

    wrapped = textwrap.wrap(title, width=18)[:5]
    y = 140
    for line in wrapped:
        draw.text((54, y), line, fill='#FFFFFF', font=font_lg)
        y += 32

    draw.line([(54, y + 18), (width - 54, y + 18)], fill=accent_hex, width=3)
    draw.text((54, y + 36), f'By {author}', fill='#CBD5E1', font=font_sm)
    draw.text((54, height - 92), f'ISBN {isbn}', fill='#64748B', font=font_xs)

    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    return ContentFile(buffer.getvalue(), name=f'cover_{isbn}.png')


class Command(BaseCommand):
    help = 'Seed the database with realistic sample data for the Library Management System.'

    @transaction.atomic
    def handle(self, *args, **options):
        if Book.objects.exists() and User.objects.filter(role=User.Role.ADMIN).exists():
            self.stdout.write(self.style.WARNING('Database already contains seeded data. Skipping.'))
            return

        self.stdout.write('Seeding Library Management System data...')
        today = timezone.localdate()

        # 1. Admin User
        admin_user, created = User.objects.get_or_create(
            username='admin',
            defaults={
                'email': 'admin@library.edu',
                'first_name': 'Eleanor',
                'last_name': 'Vance',
                'role': User.Role.ADMIN,
                'phone': '+1-555-0100',
                'address': '100 University Ave, Admin Wing',
                'is_staff': True,
                'is_superuser': True,
            },
        )
        if created:
            admin_user.set_password('Admin@1234')
            admin_user.save()

        # 2. Librarians
        librarian_specs = [
            ('librarian1', 'claire.bennett@library.edu', 'Claire', 'Bennett', 'LIB-2026-001', 'Circulation Desk', Librarian.Shift.MORNING),
            ('librarian2', 'marcus.reid@library.edu', 'Marcus', 'Reid', 'LIB-2026-002', 'Reference & Archives', Librarian.Shift.AFTERNOON),
        ]
        librarians = []
        for uname, email, fname, lname, emp_id, dept, shift in librarian_specs:
            u, c = User.objects.get_or_create(
                username=uname,
                defaults={
                    'email': email,
                    'first_name': fname,
                    'last_name': lname,
                    'role': User.Role.LIBRARIAN,
                    'phone': '+1-555-0115',
                    'address': 'Library Staff Quarters',
                },
            )
            if c:
                u.set_password('Librarian@1234')
                u.save()
            lib, _ = Librarian.objects.get_or_create(
                user=u,
                defaults={'employee_id': emp_id, 'department': dept, 'shift': shift},
            )
            librarians.append(lib)

        # 3. Students
        student_specs = [
            ('student1', 'sophia.chen@student.edu', 'Sophia', 'Chen', 'STU-2026-101', 'Computer Science', 3),
            ('student2', 'liam.patel@student.edu', 'Liam', 'Patel', 'STU-2026-102', 'Data Science', 2),
            ('student3', 'aria.morrison@student.edu', 'Aria', 'Morrison', 'STU-2026-103', 'Literature', 4),
            ('student4', 'noah.kim@student.edu', 'Noah', 'Kim', 'STU-2026-104', 'Electrical Engineering', 1),
            ('student5', 'maya.alvarez@student.edu', 'Maya', 'Alvarez', 'STU-2026-105', 'History', 2),
        ]
        students = []
        for uname, email, fname, lname, stu_id, dept, year in student_specs:
            u, c = User.objects.get_or_create(
                username=uname,
                defaults={
                    'email': email,
                    'first_name': fname,
                    'last_name': lname,
                    'role': User.Role.STUDENT,
                    'phone': '+1-555-0188',
                    'address': 'Campus Residence Hall',
                },
            )
            if c:
                u.set_password('Student@1234')
                u.save()
            stu, _ = Student.objects.get_or_create(
                user=u,
                defaults={'student_id': stu_id, 'department': dept, 'year_of_study': year},
            )
            students.append(stu)

        # 4. Categories
        cat_specs = [
            ('Computer Science', 'Software engineering, algorithms, systems, and AI.'),
            ('Data & Mathematics', 'Statistics, linear algebra, probability, and machine learning.'),
            ('Literature & Classics', 'World literature, literary criticism, and classic novels.'),
            ('History & Philosophy', 'Modern history, historiography, and philosophical thought.'),
            ('Engineering', 'Electrical, mechanical, and civil engineering foundations.'),
            ('Business & Economics', 'Microeconomics, macroeconomics, and organizational strategy.'),
        ]
        categories = {}
        for name, desc in cat_specs:
            cat, _ = Category.objects.get_or_create(name=name, defaults={'description': desc})
            categories[name] = cat

        # 5. Authors
        author_specs = [
            ('Martin Kleppmann', 'British', 'Author and distributed systems researcher.'),
            ('Robert C. Martin', 'American', 'Software engineer and clean architecture advocate.'),
            ('Thomas H. Cormen', 'American', 'Professor of Computer Science and algorithms author.'),
            ('Yuval Noah Harari', 'Israeli', 'Historian and bestselling author.'),
            ('Toni Morrison', 'American', 'Nobel Prize-winning novelist and essayist.'),
            ('Gilbert Strang', 'American', 'MIT mathematician renowned for linear algebra texts.'),
            ('Donella H. Meadows', 'American', 'Environmental scientist and systems thinker.'),
            ('Daniel Kahneman', 'Israeli-American', 'Nobel laureate in behavioral economics.'),
        ]
        authors = {}
        for name, nat, bio in author_specs:
            auth, _ = Author.objects.get_or_create(
                name=name,
                defaults={'nationality': nat, 'biography': bio},
            )
            authors[name] = auth

        # 6. Books
        book_specs = [
            ('Designing Data-Intensive Applications', '978-1449373320', 'Martin Kleppmann', 'Computer Science', "O'Reilly Media", 2017, '1st', 616, 6, 'CS-A12', '#2563EB'),
            ('Clean Code: Agile Software Craftsmanship', '978-0132350884', 'Robert C. Martin', 'Computer Science', 'Prentice Hall', 2008, '1st', 464, 5, 'CS-A04', '#0284C7'),
            ('Introduction to Algorithms', '978-0262046305', 'Thomas H. Cormen', 'Computer Science', 'MIT Press', 2022, '4th', 1312, 4, 'CS-B01', '#1D4ED8'),
            ('Introduction to Linear Algebra', '978-0980232776', 'Gilbert Strang', 'Data & Mathematics', 'Wellesley-Cambridge', 2016, '5th', 584, 5, 'MA-C03', '#3B82F6'),
            ('Sapiens: A Brief History of Humankind', '978-0062316097', 'Yuval Noah Harari', 'History & Philosophy', 'Harper', 2015, '1st', 464, 7, 'HI-D10', '#0EA5E9'),
            ('Beloved', '978-1400033416', 'Toni Morrison', 'Literature & Classics', 'Vintage', 2004, 'Reprint', 324, 3, 'LI-E07', '#6366F1'),
            ('Thinking in Systems: A Primer', '978-1603580557', 'Donella H. Meadows', 'Engineering', 'Chelsea Green', 2008, '1st', 240, 4, 'EN-F02', '#14B8A6'),
            ('Thinking, Fast and Slow', '978-0374533557', 'Daniel Kahneman', 'Business & Economics', 'Farrar, Straus', 2013, '1st', 499, 5, 'BU-G08', '#2563EB'),
        ]
        books = []
        for title, isbn, auth_name, cat_name, pub, year, ed, pages, copies, shelf, color in book_specs:
            book, created = Book.objects.get_or_create(
                isbn=isbn,
                defaults={
                    'title': title,
                    'author': authors[auth_name],
                    'category': categories[cat_name],
                    'publisher': pub,
                    'publication_year': year,
                    'edition': ed,
                    'pages': pages,
                    'total_copies': copies,
                    'available_copies': copies,
                    'shelf_location': shelf,
                    'description': f'{title} by {auth_name}. Essential academic reference available in {cat_name}.',
                },
            )
            if created and not book.cover_image:
                cover = generate_cover_image(title, auth_name, color, isbn)
                book.cover_image.save(cover.name, cover, save=True)
            books.append(book)

        lead_lib = librarians[0].user

        # 7. Active Issues, Overdue Issues, Returns & Fines
        # Active issue (not overdue)
        issue_book(
            book_id=books[0].id,
            student_id=students[0].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=3),
            due_date=today + timedelta(days=11),
            notes='Course reading assignment',
        )
        issue_book(
            book_id=books[3].id,
            student_id=students[1].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=2),
            due_date=today + timedelta(days=12),
        )

        # Overdue issues
        issue_book(
            book_id=books[1].id,
            student_id=students[2].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=20),
            due_date=today - timedelta(days=6),
            notes='Extended reference loan',
        )
        issue_book(
            book_id=books[4].id,
            student_id=students[3].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=18),
            due_date=today - timedelta(days=4),
        )

        # Historical returned issue (on time)
        hist_issue_1 = issue_book(
            book_id=books[2].id,
            student_id=students[0].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=25),
            due_date=today - timedelta(days=11),
        )
        return_book(
            issue_id=hist_issue_1.id,
            received_by=lead_lib,
            return_date=today - timedelta(days=13),
            condition=BookReturn.Condition.GOOD,
        )

        # Historical returned issue (late -> generated fine -> partially/fully paid)
        hist_issue_2 = issue_book(
            book_id=books[7].id,
            student_id=students[4].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=30),
            due_date=today - timedelta(days=16),
        )
        ret2 = return_book(
            issue_id=hist_issue_2.id,
            received_by=lead_lib,
            return_date=today - timedelta(days=11),
            condition=BookReturn.Condition.GOOD,
            notes='Returned 5 days late',
        )
        fine2 = Fine.objects.filter(book_return=ret2).first()
        if fine2:
            record_fine_payment(fine_id=fine2.id, amount=fine2.amount, collected_by=admin_user, notes='Paid at front desk')

        # Unpaid fine example
        hist_issue_3 = issue_book(
            book_id=books[5].id,
            student_id=students[1].id,
            issued_by=lead_lib,
            issue_date=today - timedelta(days=22),
            due_date=today - timedelta(days=10),
        )
        return_book(
            issue_id=hist_issue_3.id,
            received_by=lead_lib,
            return_date=today - timedelta(days=7),
            condition=BookReturn.Condition.FAIR,
        )

        # Reservations
        Reservation.objects.create(
            book=books[2],
            student=students[3],
            expiry_date=today + timedelta(days=3),
            status=Reservation.Status.PENDING,
            notes='Needed for Algorithms midterm prep',
        )
        Reservation.objects.create(
            book=books[6],
            student=students[0],
            expiry_date=today + timedelta(days=4),
            status=Reservation.Status.APPROVED,
            handled_by=lead_lib,
            notes='Ready at pickup shelf',
        )

        self.stdout.write(self.style.SUCCESS('Successfully seeded Library Management System!'))
        self.stdout.write('Demo Credentials:')
        self.stdout.write('  Admin:     admin / Admin@1234')
        self.stdout.write('  Librarian: librarian1 / Librarian@1234')
        self.stdout.write('  Student:   student1 / Student@1234')
