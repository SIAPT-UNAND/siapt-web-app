import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ImporAkun from './ImporAkun.jsx';

afterEach(cleanup);

function pilihCsv(isi) {
  const input = document.getElementById('impor-akun-input');
  fireEvent.change(input, { target: { files: [new File([isi], 'akun.csv', { type: 'text/csv' })] } });
}

describe('ImporAkun', () => {
  it('pratinjau: hanya baris siap yang dikirim; hasil server digabung dengan baris yang ditolak di browser', async () => {
    const onImpor = vi.fn().mockResolvedValue({
      dibuat: 1,
      akun: [],
      dilewati: [{ baris: 3, pengenal: '2211523002', nama: 'Budi', alasan: 'NIM sudah terdaftar.' }],
    });
    const onSelesai = vi.fn();
    render(<ImporAkun onImpor={onImpor} onSelesai={onSelesai} onBatal={vi.fn()} />);

    pilihCsv('NIM,Nama Lengkap\n2211523001,Siti Rahma\n2211523002,Budi\n123,Pendek\n');
    expect(await screen.findByText('3 baris terbaca: 2 siap diimpor, 1 bermasalah (akan dilewati)')).toBeInTheDocument();
    expect(screen.getByText('NIM minimal 8 karakter (dipakai sebagai kata sandi awal).')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Impor 2 akun' }));
    await screen.findByText(/1 akun Anggota berhasil dibuat\. Kata sandi awal masing-masing adalah NIM-nya\. 2 baris dilewati\./);
    expect(onImpor).toHaveBeenCalledWith([
      { baris: 2, pengenal: '2211523001', nama: 'Siti Rahma' },
      { baris: 3, pengenal: '2211523002', nama: 'Budi' },
    ]);
    expect(onSelesai.mock.calls[0][0].dilewati.map((d) => d.baris)).toEqual([3, 4]);
    expect(screen.getByText('Baris yang dilewati (2)')).toBeInTheDocument();
  });

  it('judul kolom salah menampilkan pesan dan tombol impor nonaktif', async () => {
    render(<ImporAkun onImpor={vi.fn()} onBatal={vi.fn()} />);
    pilihCsv('Kode,Nama\nA,B\n');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Judul kolom tidak dikenali/);
    expect(screen.getByRole('button', { name: 'Impor 0 akun' })).toBeDisabled();
  });

  it('error dari server ditampilkan dan pratinjau tetap ada', async () => {
    const onImpor = vi.fn().mockRejectedValue(new Error('Maksimal 500 baris per impor.'));
    render(<ImporAkun onImpor={onImpor} onBatal={vi.fn()} />);
    pilihCsv('NIM,Nama\n2211523001,Siti Rahma\n');
    fireEvent.click(await screen.findByRole('button', { name: 'Impor 1 akun' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Maksimal 500 baris per impor.'));
    expect(screen.getByRole('button', { name: 'Impor 1 akun' })).toBeEnabled();
  });
});
