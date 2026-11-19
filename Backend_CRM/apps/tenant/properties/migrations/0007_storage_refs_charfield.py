# Generated manually — storage refs (s3://…) instead of public URLField.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("properties", "0006_alter_propertylocation_show_exact_location"),
    ]

    operations = [
        migrations.AlterField(
            model_name="propertygallery",
            name="image_url",
            field=models.CharField(max_length=1024),
        ),
        migrations.AlterField(
            model_name="propertydocument",
            name="file_url",
            field=models.CharField(max_length=1024),
        ),
    ]
