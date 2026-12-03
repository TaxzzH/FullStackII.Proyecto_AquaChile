Situación evaluativa 1: Entrega por encargo
En la propuesta de desarrollo web para AquaChile, los estudiantes deben:
1. Backend monolítico y persistencia. Implementar un backend con Spring Boot, Node.js u otro lenguaje/framework de servidor. La solución deberá concentrar la lógica de negocio
en un monolito y conectar efectivamente con una base de datos.
a. El equipo puede utilizar Oracle, MongoDB, InsForge, Supabase, Neon Database, Alwaysdata u otra alternativa compatible; validar previamente las condiciones y límites del
plan gratuito.
b. Modelar relaciones entre ofertas, postulantes, postulaciones, solicitudes de evaluación, responsables y estados; demostrar creación, actualización y recuperación de datos.
2. Servicios REST y documentación. Exponer API REST con operaciones CRUD y validaciones, documentadas en Swagger/OpenAPI (Swagger UI o equivalente compatible con el
lenguaje elegido). Incluir respuestas y códigos de error coherentes.
3. Integración Full Stack. Conectar el frontend obligatorio en React (Bootstrap 5 o Tailwind CSS) con el backend mediante solicitudes HTTP reales. Debe verse el flujo completo sin
depender de arreglos temporales para la información principal.
4. Autenticación, sesiones y permisos. Incorporar JWT para la autenticación de los usuarios internos, protección de endpoints, cierre de sesión y persistencia segura del
estado de sesión. Diferenciar el acceso público sin login de las funciones internas autorizadas.
a. Las funciones administrativas deben protegerse en frontend y backend; ocultar un botón no sustituye una autorización real en la API.
b. Considerar al analista de reclutamiento y al profesional evaluador según el flujo estudiado; el equipo podrá resolver permisos internos sin multiplicar roles innecesarios.
5. Administración y publicación de ofertas laborales. Agregar en el panel de administración una interfaz que permita crear, editar, publicar, despublicar y consultar
ofertas. Como mínimo, cada oferta registrará cargo, categoría/familia, ubicación, modalidad (presencial, híbrida o remota), fecha de publicación, cupos, descripción,
funciones principales, requisitos, beneficios y sueldo o rango salarial.
6. Portal público de oportunidades laborales. Implementar una vista pública accesible sin iniciar sesión. Cualquier postulante deberá visualizar ofertas publicadas,
buscarlas y filtrarlas por categorías; seleccionar una oferta y abrir su detalle con todos los antecedentes relevantes. Incluir un botón claramente visible para postular.
7. Formulario de postulación y almacenamiento automático del CV. Al presionar «Postular» debe mostrarse un formulario validado que registre los datos mínimos del
postulante y permita adjuntar su CV de prueba. Al confirmar la postulación, el sistema creará automáticamente una carpeta o contenedor identificado con el nombre del
postulante y un identificador único; allí quedará almacenado el CV, vinculado a la postulación y a la oferta.
a. Se debe demostrar desde el panel autorizado la consulta de la postulación y la recuperación del archivo. El almacenamiento debe ser persistente, privado y adecuado a la
plataforma elegida; no basta guardar temporalmente en la memoria del navegador o del servidor.
b. Validar tipo/tamaño del archivo y controlar quién puede acceder al CV; usar nombres y documentos ficticios en la demostración.
8. Flujo de evaluación psicolaboral y seguimiento. Mantener la gestión de candidatos, solicitudes y evaluaciones del caso original: crear solicitud, asociar cargo y
responsable, registrar fechas y observaciones, actualizar estados y consultar listados, filtros y dashboard. Los estados de referencia son Pendiente, En proceso y
Finalizada.
9. Integración de inteligencia artificial. Integrar al menos un modelo de IA funcional que apoye la gestión laboral. Elegir y demostrar, por ejemplo, resúmenes de antecedentes o CV,
sugerencias de preguntas para entrevistas o una puntuación orientativa de adecuación de CV al cargo.
a. La IA será un apoyo al analista y no tomará decisiones automáticas de contratación o descarte. Mostrar los criterios usados, advertir sus limitaciones y dejar revisión humana
obligatoria. No enviar CV reales ni datos sensibles a terceros.
10. Calidad de software y testing. Aplicar pruebas unitarias al frontend y al backend, con cobertura mínima del 85% en cada uno por separado (líneas de código, reportadas
mediante herramienta de cobertura). Entregar evidencias reproducibles de los comandos, resultados y reportes de ambos proyectos.
a. Implementar pruebas funcionales de interfaz con React Testing Library + user-event y un ejecutor compatible (Vitest o Jest). Se admite complementar con Playwright o
Cypress para pruebas de extremo a extremo, MSW para simular APIs y/o Storybook para escenarios de componentes.
b. Probar al menos: login/autorización, publicación y filtrado de ofertas, postulación y adjunto de CV, validaciones, cambio de estados y flujo integrado.
11. Despliegue y seguridad de demostración. Entregar una versión funcional y accesible. Se recomienda desplegar el backend en Render, AWS, Railway u otra plataforma
equivalente, sujeto a planes gratuitos o créditos disponibles; preferentemente también el frontend y la base de datos. En caso de no disponer de backend público, demostrarlo
localmente y justificar la limitación técnica.

Documentos requeridos del proyecto por el grupo:
Entregables:
▪ Enlace público a GitHub del frontend y del backend (o monorepositorio con carpetas separadas); historial de commits y participación de cada integrante identificables.
▪ Proyectos frontend y backend comprimidos, sin secretos, claves privadas ni carpetas de dependencias.
▪ Manual de usuario profesional para AquaChile, con capturas de pantalla del acceso interno, ofertas, postulación pública, evaluación y dashboard.
▪ Documento técnico de integración: arquitectura, modelo de datos, endpoints/Swagger, JWT, variables de entorno, despliegue, almacenamiento de CV, integración de IA y
decisiones de seguridad.
▪ Informe de pruebas con cobertura independiente frontend/backend (≥85%), resultados unitarios y funcionales; enlaces de demostración y credenciales ficticias de prueba cuando
corresponda.

Situación evaluativa 2: Presentación
Cada equipo dispondrá de 30 minutos para exponer y demostrar la solución ante la empresa. Todos los integrantes deberán intervenir en igual medida, usando lenguaje
técnico y explicando su propia contribución: problemática, arquitectura, API/Swagger/JWT, base de datos, flujo público y administrativo, CV, IA, pruebas, documentación y
despliegue. La nota será individual considerando dominio técnico, respuestas a preguntas y aportes comprobables en GitHub. Es una oportunidad para demostrar
profesionalismo y capacidad de asumir desafíos reales de la industria.
