from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils.text import slugify


class Category(models.Model):
    """Book subject category."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'Categories'
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or 'category'
            slug = base
            counter = 1
            while Category.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{counter}'
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Author(models.Model):
    """Book author details."""

    name = models.CharField(max_length=150, db_index=True)
    nationality = models.CharField(max_length=100, blank=True)
    biography = models.TextField(blank=True)
    website = models.URLField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(fields=['name'], name='unique_author_name'),
        ]

    def __str__(self) -> str:
        return self.name


class Book(models.Model):
    """Library book catalog record with copy counts and shelf metadata."""

    title = models.CharField(max_length=255, db_index=True)
    isbn = models.CharField(max_length=20, unique=True, db_index=True)
    author = models.ForeignKey(
        Author,
        on_delete=models.PROTECT,
        related_name='books',
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='books',
    )
    publisher = models.CharField(max_length=150, blank=True)
    publication_year = models.PositiveIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1000), MaxValueValidator(2100)],
    )
    edition = models.CharField(max_length=50, blank=True)
    language = models.CharField(max_length=50, default='English')
    pages = models.PositiveIntegerField(null=True, blank=True)
    total_copies = models.PositiveIntegerField(
        default=1,
        validators=[MinValueValidator(1)],
    )
    available_copies = models.PositiveIntegerField(default=1)
    shelf_location = models.CharField(max_length=60, blank=True)
    description = models.TextField(blank=True)
    cover_image = models.ImageField(upload_to='covers/', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', 'title']
        constraints = [
            models.CheckConstraint(
                condition=Q(available_copies__gte=0),
                name='book_available_copies_non_negative',
            ),
            models.CheckConstraint(
                condition=Q(available_copies__lte=F('total_copies')),
                name='book_available_lte_total',
            ),
        ]

    def clean(self):
        if self.available_copies > self.total_copies:
            raise ValidationError(
                {'available_copies': 'Available copies cannot exceed total copies.'}
            )

    @property
    def is_available(self) -> bool:
        return self.available_copies > 0

    @property
    def availability_status(self) -> str:
        if self.available_copies <= 0:
            return 'UNAVAILABLE'
        if self.available_copies <= 2:
            return 'LOW_STOCK'
        return 'AVAILABLE'

    def __str__(self) -> str:
        return f'{self.title} ({self.isbn})'
