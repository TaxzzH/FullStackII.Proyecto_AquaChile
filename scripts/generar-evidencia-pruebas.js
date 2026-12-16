import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(raiz, 'proyectoAquaChile');
const backend = path.join(raiz, 'backendAquaChile');
const carpetaSalida = path.join(raiz, 'docs', 'evidencias', 'cobertura');
const umbralLineas = 85;

const ejecutarCobertura = (directorio) => {
  const resultado = spawnSync('npm run coverage', {
    cwd: directorio,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    shell: true,
    windowsHide: true,
  });
  const salida = `${resultado.stdout ?? ''}${resultado.stderr ?? ''}`.replace(
    /\u001b\[[0-?]*[ -/]*[@-~]/g,
    ''
  );
  if (resultado.error) throw resultado.error;
  return { codigo: resultado.status ?? 1, salida };
};

const ejecutarGit = (argumentos) => {
  const resultado = spawnSync('git', argumentos, { cwd: raiz, encoding: 'utf8' });
  if (resultado.status !== 0) return 'no disponible';
  return resultado.stdout.trim() || 'no disponible';
};

const estadoArbolFuente = () => {
  const resultado = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: raiz,
    encoding: 'utf8',
  });
  if (resultado.status !== 0) return 'no disponible';
  const cambiosFuente = resultado.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((linea) => !linea.slice(3).replaceAll('\\', '/').startsWith('docs/evidencias/cobertura/'));
  return cambiosFuente.length === 0 ? 'limpio' : `modificado (${cambiosFuente.length} archivo(s))`;
};

const formatoPct = (valor) => (Number.isFinite(valor) ? `${valor.toFixed(2)}%` : 'N/D');
const sinSaltosExcesivos = (texto) => texto.trim().replace(/\r\n/g, '\n');
const sanitizarSalida = (texto) =>
  texto
    .split(raiz).join('<repo>')
    .split(raiz.replaceAll('\\', '/')).join('<repo>')
    .replaceAll('AquaChile2026!', '[CLAVE_DEMO]');
const leerResumen = (salida, etiqueta) => {
  const linea = salida.match(new RegExp(`^\\s*${etiqueta}\\s+(.+)$`, 'm'))?.[1] ?? '';
  const aprobadas = Number(linea.match(/(\d+)\s+passed/)?.[1] ?? 0);
  const fallidas = Number(linea.match(/(\d+)\s+failed/)?.[1] ?? 0);
  return { aprobadas, fallidas, total: aprobadas + fallidas };
};

await mkdir(carpetaSalida, { recursive: true });
await rm(path.join(frontend, 'coverage', 'coverage-summary.json'), { force: true });

const resultados = [
  { nombre: 'Frontend', directorio: frontend, archivoLog: 'resultado-frontend.txt' },
  { nombre: 'Backend', directorio: backend, archivoLog: 'resultado-backend.txt' },
].map((suite) => ({ ...suite, ...ejecutarCobertura(suite.directorio) }));

for (const suite of resultados) {
  await writeFile(
    path.join(carpetaSalida, suite.archivoLog),
    `Comando: npm run coverage\nDirectorio: ${path.relative(raiz, suite.directorio)}\nCódigo de salida: ${suite.codigo}\n\n${sinSaltosExcesivos(sanitizarSalida(suite.salida))}\n`,
    'utf8'
  );
}

let frontendMetrics = null;
try {
  const frontendJson = JSON.parse(
    await readFile(path.join(frontend, 'coverage', 'coverage-summary.json'), 'utf8')
  );
  frontendMetrics = frontendJson.total;
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const backendMetrics = resultados[1].salida.match(
  /all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/
);
const backendTests = resultados[1].salida.match(/tests\s+(\d+)\s*\n/);
const backendPassed = resultados[1].salida.match(/pass\s+(\d+)\s*\n/);
const frontendTestFiles = leerResumen(resultados[0].salida, 'Test Files');
const frontendTests = leerResumen(resultados[0].salida, 'Tests');

const metricas = {
  generadoEn: new Date().toISOString(),
  rama: ejecutarGit(['branch', '--show-current']),
  commit: ejecutarGit(['rev-parse', '--short', 'HEAD']),
  estadoArbolFuente: estadoArbolFuente(),
  frontend: {
    archivosDePrueba: frontendTestFiles.total,
    archivosAprobados: frontendTestFiles.aprobadas,
    archivosFallidos: frontendTestFiles.fallidas,
    pruebas: frontendTests.total,
    pruebasAprobadas: frontendTests.aprobadas,
    pruebasFallidas: frontendTests.fallidas,
    lineas: frontendMetrics?.lines?.pct ?? null,
    lineasCubiertas: frontendMetrics?.lines?.covered ?? null,
    lineasTotales: frontendMetrics?.lines?.total ?? null,
    ramas: frontendMetrics?.branches?.pct ?? null,
    funciones: frontendMetrics?.functions?.pct ?? null,
    codigoSalida: resultados[0].codigo,
  },
  backend: {
    pruebas: Number(backendTests?.[1] ?? 0),
    pruebasAprobadas: Number(backendPassed?.[1] ?? 0),
    pruebasFallidas: Number(backendTests?.[1] ?? 0) - Number(backendPassed?.[1] ?? 0),
    lineas: backendMetrics ? Number(backendMetrics[1]) : null,
    ramas: backendMetrics ? Number(backendMetrics[2]) : null,
    funciones: backendMetrics ? Number(backendMetrics[3]) : null,
    codigoSalida: resultados[1].codigo,
  },
};

await writeFile(
  path.join(carpetaSalida, 'metricas.json'),
  `${JSON.stringify(metricas, null, 2)}\n`,
  'utf8'
);

const pruebasAprobadas =
  resultados.every((resultado) => resultado.codigo === 0) &&
  metricas.frontend.pruebas > 0 &&
  metricas.frontend.pruebasAprobadas === metricas.frontend.pruebas &&
  metricas.frontend.archivosAprobados === metricas.frontend.archivosDePrueba &&
  metricas.backend.pruebas > 0 &&
  metricas.backend.pruebasAprobadas === metricas.backend.pruebas &&
  metricas.frontend.lineas >= umbralLineas &&
  metricas.backend.lineas >= umbralLineas;
const fecha = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'long',
  timeStyle: 'long',
  timeZone: 'America/Santiago',
}).format(new Date());
const estado = pruebasAprobadas ? 'APROBADO' : 'NO APROBADO';
const notaEstadoArbol =
  metricas.estadoArbolFuente === 'limpio'
    ? ''
    : '\n> El árbol de archivos fuente/documentación tenía cambios sin commit. El hash muestra el HEAD previo, no identifica por sí solo todos los archivos evaluados. Volver a generar este informe después de guardar los cambios en Git.\n';

const informe = `# Informe de pruebas y cobertura

**Estado:** ${estado}  
**Fecha de ejecución:** ${fecha} (America/Santiago)  
**Rama:** \`${metricas.rama}\`  
**Commit HEAD:** \`${metricas.commit}\`  
**Árbol de archivos fuente/documentación:** ${metricas.estadoArbolFuente}  
**Umbral requerido:** ${umbralLineas}% de líneas en cada capa
${notaEstadoArbol}

## Resultados

| Capa | Pruebas | Líneas | Ramas | Funciones | Estado |
|---|---:|---:|---:|---:|---|
| Frontend | ${metricas.frontend.pruebasAprobadas}/${metricas.frontend.pruebas} aprobadas en ${metricas.frontend.archivosAprobados}/${metricas.frontend.archivosDePrueba} archivos | ${formatoPct(metricas.frontend.lineas)} (${metricas.frontend.lineasCubiertas ?? 'N/D'}/${metricas.frontend.lineasTotales ?? 'N/D'}) | ${formatoPct(metricas.frontend.ramas)} | ${formatoPct(metricas.frontend.funciones)} | ${resultados[0].codigo === 0 && metricas.frontend.lineas >= umbralLineas ? 'Aprobado' : 'Fallido'} |
| Backend | ${metricas.backend.pruebasAprobadas}/${metricas.backend.pruebas} aprobadas | ${formatoPct(metricas.backend.lineas)} | ${formatoPct(metricas.backend.ramas)} | ${formatoPct(metricas.backend.funciones)} | ${resultados[1].codigo === 0 && metricas.backend.lineas >= umbralLineas ? 'Aprobado' : 'Fallido'} |

## Reproducción

Desde la raíz del repositorio, ejecutar:

\`\`\`bash
node scripts/generar-evidencia-pruebas.js
\`\`\`

El script ejecuta \`npm run coverage\` por separado en \`proyectoAquaChile/\` y \`backendAquaChile/\`, aplica el umbral mínimo y actualiza este informe, \`metricas.json\` y los logs completos de ambas ejecuciones. Un error de pruebas o cobertura insuficiente termina con código distinto de cero.

## Alcance de la evidencia

La suite automatizada verifica lógica, componentes e integración con dependencias simuladas. El resultado acredita las pruebas ejecutadas y su cobertura de código; por sí solo no acredita una prueba de aceptación con MySQL, Gemini, Google Drive, Resend, Google Calendar/Meet ni un despliegue externo. Esas validaciones requieren configuración de demostración y evidencia manual separada.

## Salidas detalladas

- [Log frontend](resultado-frontend.txt)
- [Log backend](resultado-backend.txt)
- [Métricas JSON](metricas.json)
`;

await writeFile(path.join(carpetaSalida, 'Informe_Cobertura.md'), informe, 'utf8');

console.log(informe);
if (!pruebasAprobadas) process.exitCode = 1;
