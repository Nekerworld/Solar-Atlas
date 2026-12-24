from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("api", "0003_conversation_mode")]
    operations = [
        migrations.AlterField(model_name="conversation", name="item_id",
                              field=models.CharField(max_length=200, db_index=True)),
        migrations.AlterField(model_name="chatturn", name="observed_item_id",
                              field=models.CharField(max_length=200, blank=True, null=True, default=None)),
    ]
