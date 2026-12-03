import { apiRequest } from './apiClient.js';

/** Profil akun yang sedang login (semua peran). */
export function ambilProfil() {
  return apiRequest('/profil');
}

export function ubahNamaProfil(nama) {
  return apiRequest('/profil', { method: 'PATCH', body: { nama } });
}

export function gantiKataSandi(kataSandiLama, kataSandiBaru) {
  return apiRequest('/profil/kata-sandi', {
    method: 'PATCH',
    body: { kata_sandi_lama: kataSandiLama, kata_sandi_baru: kataSandiBaru },
  });
}
