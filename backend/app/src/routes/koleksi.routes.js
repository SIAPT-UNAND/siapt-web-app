import { Router } from 'express';
import {
  getKategoriList,
  getFormOptions,
  getLokasiRakOptions,
  getKoleksi,
  getKoleksiById,
  createKoleksi,
  importKoleksi,
  updateKoleksi,
  updateKoleksiStatus,
  deleteKoleksi,
} from '../controllers/koleksi.controller.js';
import { penggunaSementara, hanyaPeran } from '../middleware/penggunaSementara.js';
import { ROLE } from '../constants/status.js';

const router = Router();

router.get('/kategori', getKategoriList);
router.get('/opsi-form', getFormOptions);
router.get('/lokasi-rak', getLokasiRakOptions);
router.post('/import', penggunaSementara, hanyaPeran(ROLE.PUSTAKAWAN), importKoleksi);
router.get('/', getKoleksi);
router.get('/:id', getKoleksiById);
router.post('/', penggunaSementara, hanyaPeran(ROLE.PUSTAKAWAN), createKoleksi);
router.patch('/:id/status', penggunaSementara, hanyaPeran(ROLE.PUSTAKAWAN), updateKoleksiStatus);
router.put('/:id', penggunaSementara, hanyaPeran(ROLE.PUSTAKAWAN), updateKoleksi);
router.delete('/:id', penggunaSementara, hanyaPeran(ROLE.PUSTAKAWAN), deleteKoleksi);

export default router;
