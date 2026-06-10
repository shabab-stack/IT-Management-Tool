import * as service from './service.js';

export async function kpis(req, res, next) {
  try { res.json(await service.kpis()); }
  catch (err) { next(err); }
}

export async function badgeCounts(req, res, next) {
  try { res.json(await service.getBadgeCounts()); }
  catch (err) { next(err); }
}

export async function csvExport(req, res, next) {
  try {
    const { csv, filename } = await service.csvExport(req.params.module);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) { next(err); }
}
