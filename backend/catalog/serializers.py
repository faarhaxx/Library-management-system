from rest_framework import serializers

from .models import Author, Book, Category


class CategorySerializer(serializers.ModelSerializer):
    books_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'description', 'books_count', 'created_at']
        read_only_fields = ['id', 'slug', 'created_at']


class AuthorSerializer(serializers.ModelSerializer):
    books_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Author
        fields = ['id', 'name', 'nationality', 'biography', 'website', 'books_count', 'created_at']
        read_only_fields = ['id', 'created_at']


class BookSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source='author.name', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    is_available = serializers.ReadOnlyField()
    availability_status = serializers.ReadOnlyField()
    cover_image_url = serializers.SerializerMethodField()
    issued_copies = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            'id',
            'title',
            'isbn',
            'author',
            'author_name',
            'category',
            'category_name',
            'publisher',
            'publication_year',
            'edition',
            'language',
            'pages',
            'total_copies',
            'available_copies',
            'issued_copies',
            'shelf_location',
            'description',
            'cover_image',
            'cover_image_url',
            'is_available',
            'availability_status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {
            'available_copies': {'required': False},
        }

    def get_cover_image_url(self, obj):
        if not obj.cover_image:
            return None
        request = self.context.get('request')
        url = obj.cover_image.url
        return request.build_absolute_uri(url) if request else url

    def get_issued_copies(self, obj):
        return max(0, obj.total_copies - obj.available_copies)

    def validate_isbn(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('ISBN is required.')
        return cleaned

    def validate(self, attrs):
        instance = self.instance
        total_copies = attrs.get('total_copies', instance.total_copies if instance else 1)
        if total_copies < 1:
            raise serializers.ValidationError({'total_copies': 'Total copies must be at least 1.'})

        if instance is None:
            available_copies = attrs.get('available_copies', total_copies)
            if available_copies < 0 or available_copies > total_copies:
                raise serializers.ValidationError(
                    {'available_copies': 'Available copies must be between 0 and total copies.'}
                )
            attrs['available_copies'] = available_copies
        else:
            currently_issued = max(0, instance.total_copies - instance.available_copies)
            if total_copies < currently_issued:
                raise serializers.ValidationError(
                    {
                        'total_copies': (
                            f'Cannot reduce total copies below {currently_issued} '
                            f'currently issued copies.'
                        )
                    }
                )
            if 'available_copies' in attrs:
                avail = attrs['available_copies']
                if avail < 0 or avail > total_copies:
                    raise serializers.ValidationError(
                        {'available_copies': 'Available copies must be between 0 and total copies.'}
                    )
            elif 'total_copies' in attrs:
                attrs['available_copies'] = total_copies - currently_issued

        return attrs
