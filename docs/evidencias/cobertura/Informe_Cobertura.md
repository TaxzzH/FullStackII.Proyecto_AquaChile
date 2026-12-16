# Informe de pruebas y cobertura

**Estado:** APROBADO  
**Fecha de ejecución:** 16 de diciembre de 2026, 6:32:45 p. m. CLST (America/Santiago)  
**Rama:** `feature/calendar-meet`  
**Commit HEAD:** `04dc3c3`  
**Árbol de archivos fuente/documentación:** limpio  
**Umbral requerido:** 85% de líneas en cada capa


## Resultados

| Capa | Pruebas | Líneas | Ramas | Funciones | Estado |
|---|---:|---:|---:|---:|---|
| Frontend | 82/82 aprobadas en 16/16 archivos | 89.90% (721/802) | 87.58% | 79.62% | Aprobado |
| Backend | 118/118 aprobadas | 95.27% | 93.62% | 90.85% | Aprobado |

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
