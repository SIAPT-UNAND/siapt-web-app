import { Pagination } from '../../components/ui/Display.jsx';

export default function Paginasi({ halaman, totalHalaman, onGanti }) {
  return <Pagination page={halaman} pages={totalHalaman} onChange={onGanti} />;
}
