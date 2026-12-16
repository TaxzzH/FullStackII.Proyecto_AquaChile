# Informe de pruebas y cobertura

**Estado:** APROBADO  
**Fecha de ejecución:** 16 de diciembre de 2026 a las 12:02:03 p. m. CLST (America/Santiago)  
**Rama:** `feature/cobertura-backend`  
**Commit HEAD:** `065ce66`  
**Árbol de archivos fuente/documentación:** modificado (29 archivo(s))  
**Umbral requerido:** 85% de líneas en cada capa

> El árbol de archivos fuente/documentación tenía cambios sin commit. El hash muestra el HEAD previo, no identifica por sí solo todos los archivos evaluados. Volver a generar este informe después de guardar los cambios en Git.


## Resultados

| Capa | Pruebas | Líneas | Ramas | Funciones | Estado |
|---|---:|---:|---:|---:|---|
| Frontend | 74/74 aprobadas en 16/16 archivos | 88.99% (655/736) | 86.13% | 78.86% | Aprobado |
| Backend | 94/94 aprobadas | 94.35% | 94.53% | 88.80% | Aprobado |

## Reproducción

Desde la raíz del repositorio, ejecutar:

```bash
node scripts/generar-evidencia-pruebas.js
```

El script ejecuta `npm run coverage` por separado en `proyectoAquaChile/` y `backendAquaChile/`, aplica el umbral mínimo y actualiza este informe, `metricas.json` y los logs completos de ambas ejecuciones. Un error de pruebas o cobertura insuficiente termina con código distinto de cero.

## Alcance de la evidencia

La suite automatizada verifica lógica, componentes e integración con dependencias simuladas. El resultado acredita las pruebas ejecutadas y su cobertura de código; por sí solo no acredita una prueba de aceptación con MySQL, Gemini, Google Drive, Resend, Google Calendar/Meet ni un despliegue externo. Esas validaciones requieren configuración de demostración y evidencia manual separada.

## Salidas detalladas

- [Log frontend](resultado-frontend.txt)
- [Log backend](resultado-backend.txt)
- [Métricas JSON](metricas.json)
