from django.db.models import Count, ProtectedError, Q
from rest_framework import status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import IsAdminOrLibrarianOrReadOnly
from .models import Author, Book, Category
from .serializers import AuthorSerializer, BookSerializer, CategorySerializer


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrLibrarianOrReadOnly]

    def get_queryset(self):
        qs = Category.objects.annotate(books_count=Count('books', distinct=True)).order_by('name')
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))
        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            return Response(
                {'detail': 'Cannot delete category that still has books assigned.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AuthorViewSet(viewsets.ModelViewSet):
    serializer_class = AuthorSerializer
    permission_classes = [IsAdminOrLibrarianOrReadOnly]

    def get_queryset(self):
        qs = Author.objects.annotate(books_count=Count('books', distinct=True)).order_by('name')
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(nationality__icontains=search))
        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            return Response(
                {'detail': 'Cannot delete author who still has books in the catalog.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BookViewSet(viewsets.ModelViewSet):
    serializer_class = BookSerializer
    permission_classes = [IsAdminOrLibrarianOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = Book.objects.select_related('author', 'category').order_by('-created_at', 'title')
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(isbn__icontains=search)
                | Q(author__name__icontains=search)
                | Q(category__name__icontains=search)
                | Q(publisher__icontains=search)
            )
        category_id = self.request.query_params.get('category')
        if category_id:
            qs = qs.filter(category_id=category_id)
        author_id = self.request.query_params.get('author')
        if author_id:
            qs = qs.filter(author_id=author_id)
        availability = self.request.query_params.get('availability', '').lower()
        if availability == 'available':
            qs = qs.filter(available_copies__gt=0)
        elif availability == 'unavailable':
            qs = qs.filter(available_copies=0)
        ordering = self.request.query_params.get('ordering', '').strip()
        allowed_orderings = {
            'title': 'title',
            '-title': '-title',
            'newest': '-created_at',
            'oldest': 'created_at',
            'available': '-available_copies',
        }
        if ordering in allowed_orderings:
            qs = qs.order_by(allowed_orderings[ordering])
        return qs

    def destroy(self, request, *args, **kwargs):
        if request.user.role != User.Role.ADMIN:
            return Response(
                {'detail': 'Only administrators can delete books from the catalog.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        book = self.get_object()
        try:
            book.delete()
        except ProtectedError:
            return Response(
                {'detail': 'Cannot delete book with existing issue or circulation records.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)
