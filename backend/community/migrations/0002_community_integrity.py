import io
from hashlib import sha256

import django.db.models.deletion
from django.conf import settings
from django.core.files.base import ContentFile
from django.db import migrations, models
from django.db.models import Count

from community.catalog import object_id
from community.images import jpeg_pair


def migrate_content(apps, schema_editor):
    database = schema_editor.connection.alias
    Review = apps.get_model('community', 'Review')
    SkyShot = apps.get_model('community', 'SkyShot')
    reviews = Review.objects.using(database)
    for target in reviews.filter(kind='object').values_list('target', flat=True).distinct():
        canonical = object_id(target)
        if canonical and canonical != target:
            reviews.filter(kind='object', target=target).update(target=canonical)
    duplicates = list(reviews.order_by().values('author_id', 'kind', 'target')
                      .annotate(total=Count('pk')).filter(total__gt=1))
    for group in duplicates:
        group.pop('total')
        same_target = reviews.filter(**group)
        latest = same_target.order_by('-created_at', '-pk').values_list('pk', flat=True).first()
        same_target.exclude(pk=latest).update(archived=True)

    for shot in SkyShot.objects.using(database).iterator(chunk_size=16):
        data = bytes(shot.legacy_image)
        _, thumbnail = jpeg_pair(io.BytesIO(data))
        for field, content, folder in ((shot.image, data, 'photos'), (shot.thumbnail, thumbnail, 'thumbs')):
            digest = sha256(content).hexdigest()[:16]
            name = f'community/{folder}/legacy-{shot.pk}-{digest}.jpg'
            field.name = name if field.storage.exists(name) else field.storage.save(name, ContentFile(content))
        shot.save(using=database, update_fields=['image', 'thumbnail'])


def restore_content(apps, schema_editor):
    database = schema_editor.connection.alias
    SkyShot = apps.get_model('community', 'SkyShot')
    for shot in SkyShot.objects.using(database).iterator(chunk_size=16):
        with shot.image.open('rb') as original:
            shot.legacy_image = original.read()
        shot.save(using=database, update_fields=['legacy_image'])
    apps.get_model('community', 'Review').objects.using(database).update(archived=False)


class Migration(migrations.Migration):
    dependencies = [('community', '0001_initial'), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    operations = [
        migrations.AddField('review', 'archived', models.BooleanField(default=False, editable=False)),
        migrations.RenameField('skyshot', 'image', 'legacy_image'),
        migrations.AlterField('skyshot', 'legacy_image', models.BinaryField(null=True)),
        migrations.AddField('skyshot', 'image', models.ImageField(upload_to='community/photos', max_length=200, default=''), preserve_default=False),
        migrations.AddField('skyshot', 'thumbnail', models.ImageField(upload_to='community/thumbs', max_length=200, default=''), preserve_default=False),
        migrations.RunPython(migrate_content, restore_content),
        migrations.RemoveField('skyshot', 'legacy_image'),
        migrations.AddConstraint('review', models.UniqueConstraint(
            fields=['author', 'kind', 'target'], condition=models.Q(archived=False), name='community_one_active_review')),
        migrations.CreateModel(
            name='ShotComment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('body', models.TextField(max_length=2000)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('author', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to=settings.AUTH_USER_MODEL)),
                ('shot', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='comments', to='community.skyshot')),
            ],
            options={'ordering': ['-created_at', '-pk']},
        ),
        migrations.CreateModel(
            name='ShotLike',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('author', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to=settings.AUTH_USER_MODEL)),
                ('shot', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='likes', to='community.skyshot')),
            ],
            options={'constraints': [models.UniqueConstraint(fields=('shot', 'author'), name='community_unique_shot_like')]},
        ),
        migrations.CreateModel(
            name='Report',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('kind', models.CharField(max_length=8, choices=[('review', '리뷰'), ('shot', '사진'), ('comment', '댓글')])),
                ('target_id', models.PositiveBigIntegerField()),
                ('reason', models.TextField(max_length=500)),
                ('target_excerpt', models.TextField(max_length=500, blank=True)),
                ('resolved', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('reporter', models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ],
            options={'ordering': ['-created_at', '-pk'], 'constraints': [
                models.UniqueConstraint(fields=('reporter', 'kind', 'target_id'), name='community_unique_report')]},
        ),
    ]
