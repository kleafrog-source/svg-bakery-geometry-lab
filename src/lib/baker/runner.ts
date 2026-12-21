// Серверный раннер Python-бейкера: детекция интерпретатора и запуск
// сгенерированного скрипта во временной папке. Используется /api/bake,
// галереей (запекание animation.svg) и MCP-инструментом bake_svg.
import { execFile } from 'child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import type { BakeConfig } from '@/lib/baker/config';
import { buildPythonScript } from '@/lib/baker/pythonScript';
import type { BakeReport } from '@/lib/baker/api';

const execFileAsync = promisify(execFile);

const PY_CANDIDATES = [
  'python',
  'python3',
  '/usr/bin/python3',
  '/usr/local/bin/python3',
  '/home/z/.venv/bin/python3',
];
const PY_DETECT_TTL_MS = 60_000;

let cachedPython: { bin: string | null; version?: string; at: number } | null = null;

export async function detectPython(): Promise<{ bin: string | null; version?: string }> {
  const now = Date.now();
  if (cachedPython && now - cachedPython.at < PY_DETECT_TTL_MS) {
    return { bin: cachedPython.bin, version: cachedPython.version };
  }
  let bin: string | null = null;
  let version: string | undefined;
  for (const candidate of PY_CANDIDATES) {
    try {
      const { stdout } = await execFileAsync(candidate, ['--version'], { timeout: 5000 });
      bin = candidate;
      version = stdout.trim();
      break;
    } catch {
      // try next candidate
    }
  }
  cachedPython = { bin, version, at: now };
  return { bin, version };
}

export interface BakeRunResult {
  /** true, если Python-процесс реально завершился и произвёл SVG. */
  ok: boolean;
  pythonSource: string;
  svg: string | null;
  staticSvg: string | null;
  report: BakeReport | null;
  version?: string;
  error?: string;
  /** Время выполнения Python-процесса, мс. */
  durationMs: number;
}

/**
 * Генерирует Python-бейкер для конфигурации и запускает его во временной папке.
 * Возвращает SVG, статический фолбэк и JSON-отчёт бейкера.
 */
export async function runPythonBake(cfg: BakeConfig): Promise<BakeRunResult> {
  const pythonSource = buildPythonScript(cfg);
  const { bin, version } = await detectPython();
  const started = Date.now();
  if (!bin) {
    return {
      ok: false,
      pythonSource,
      svg: null,
      staticSvg: null,
      report: null,
      error:
        'Python не найден на сервере. Скачайте скрипт и запустите локально: python3 baker.py',
      durationMs: 0,
    };
  }
  const dir = mkdtempSync(join(tmpdir(), 'svg-bakery-'));
  try {
    const scriptPath = join(dir, 'baker.py');
    const outPath = join(dir, 'out.svg');
    writeFileSync(scriptPath, pythonSource, 'utf-8');
    const { stdout } = await execFileAsync(bin, [scriptPath, outPath, '--json'], {
      timeout: 120_000,
      maxBuffer: 16 * 1024 * 1024,
    });
    const durationMs = Date.now() - started;
    let report: BakeReport;
    try {
      report = JSON.parse(stdout) as BakeReport;
    } catch {
      return {
        ok: false,
        pythonSource,
        svg: null,
        staticSvg: null,
        report: null,
        version,
        error: 'не удалось разобрать отчёт бейкера: ' + stdout.slice(0, 400),
        durationMs,
      };
    }
    if (!existsSync(outPath)) {
      return {
        ok: false,
        pythonSource,
        svg: null,
        staticSvg: null,
        report,
        version,
        error: 'бейкер не создал файл SVG',
        durationMs,
      };
    }
    const svg = readFileSync(outPath, 'utf-8');
    const staticPath = join(dir, 'out-static.svg');
    const staticSvg =
      report.static_bytes && existsSync(staticPath) ? readFileSync(staticPath, 'utf-8') : null;
    delete (report as Partial<BakeReport> & { filename?: string; static_filename?: string })
      .filename;
    delete (report as Partial<BakeReport> & { filename?: string; static_filename?: string })
      .static_filename;
    return { ok: true, pythonSource, svg, staticSvg, report, version, durationMs };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      pythonSource,
      svg: null,
      staticSvg: null,
      report: null,
      version,
      error: 'ошибка запуска Python: ' + message.slice(0, 600),
      durationMs: Date.now() - started,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
