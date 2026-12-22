# Avisos por correo (US 2.1.3 y US 1.8.3): la API envía con Amazon SES desde la EC2.
#
# Aquí solo va el permiso. El remitente (MAIL_FROM) es una dirección real, así que no se
# escribe en el repo: se verifica en SES y se guarda en SSM a mano (infra/README.md,
# "Correo"). Mientras la cuenta de SES esté en sandbox, solo llegan correos a direcciones
# verificadas.

# El rol de la EC2 se creó a mano (infra/README.md, Cambios manuales del 26/10); la
# política en línea sí la gestiona Terraform.
resource "aws_iam_role_policy" "ec2_send_email" {
  name = "send-email"
  role = "es-b2-ec2"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid      = "SendNotificationEmails"
      Effect   = "Allow"
      Action   = ["ses:SendEmail"]
      Resource = "arn:aws:ses:${var.region}:${local.account_id}:identity/*"
    }]
  })
}
