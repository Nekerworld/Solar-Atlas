from django.contrib import admin
from django.urls import reverse
from django.utils.html import format_html

from .models import Report, Review, ShotComment, ShotLike, SkyShot


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ['author', 'kind', 'target', 'rating', 'archived', 'created_at']
    list_filter = ['kind', 'rating', 'archived']
    search_fields = ['author__username', 'target', 'body']
    readonly_fields = ['author', 'kind', 'target', 'created_at', 'archived']

    def has_add_permission(self, request):
        return False


@admin.register(SkyShot)
class SkyShotAdmin(admin.ModelAdmin):
    list_display = ['title', 'author', 'created_at']
    search_fields = ['title', 'body', 'author__username']
    readonly_fields = ['author', 'image', 'thumbnail', 'sky', 'created_at', 'photo_link']
    exclude = ['image', 'thumbnail']

    @admin.display(description='게시 사진')
    def photo_link(self, photo):
        return format_html('<a href="/api/v1/sky-shots/{}/image/">사진 열기</a>', photo.pk)

    def has_add_permission(self, request):
        return False


@admin.register(ShotComment)
class ShotCommentAdmin(admin.ModelAdmin):
    list_display = ['shot', 'author', 'created_at']
    search_fields = ['body', 'author__username']
    readonly_fields = ['shot', 'author', 'created_at']

    def has_add_permission(self, request):
        return False


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ['kind', 'target_link', 'reporter', 'resolved', 'created_at']
    list_filter = ['resolved', 'kind']
    search_fields = ['reporter__username', 'reason', 'target_excerpt']
    readonly_fields = ['reporter', 'kind', 'target_id', 'reason', 'target_excerpt', 'created_at', 'target_link']
    actions = ['resolve']

    @admin.display(description='신고 대상')
    def target_link(self, report):
        model = {Report.Kind.REVIEW: Review, Report.Kind.SHOT: SkyShot, Report.Kind.COMMENT: ShotComment}[report.kind]
        if not model.objects.filter(pk=report.target_id).exists():
            return '삭제됨'
        url = reverse(f'admin:community_{model._meta.model_name}_change', args=[report.target_id])
        return format_html('<a href="{}">#{}</a>', url, report.target_id)

    @admin.action(description='선택한 신고 처리 완료')
    def resolve(self, request, queryset):
        queryset.update(resolved=True)

    def has_add_permission(self, request):
        return False


admin.site.register(ShotLike)
