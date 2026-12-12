import DaftarKoleksi from './DaftarKoleksi.jsx';
import PeminjamanBuku from './PeminjamanBuku.jsx';
import PengembalianBuku from './PengembalianBuku.jsx';

export default function PustakawanPage({
  activeMenu,
  currentUser,
  serverPagination = false,
  refreshKey = 0,
  collections,
  dbCategories,
  dbAuthors,
  dbPublishers,
  dbRaks,
  nextBookId,
  isLoadingCollections,
  collectionError,
  onRefreshCollections,
  onAddCollection,
  onImportCollections,
  onUpdateCollection,
  onToggleCollectionStatus,
  onDeleteCollection,
  loans,
}) {
  return (
    <div className="page-container">
      {activeMenu === 'daftar-koleksi' && (
        <DaftarKoleksi
          serverPagination={serverPagination}
          refreshKey={refreshKey}
          collections={collections}
          dbCategories={dbCategories}
          dbAuthors={dbAuthors}
          dbPublishers={dbPublishers}
          dbRaks={dbRaks}
          nextBookId={nextBookId}
          isLoadingCollections={isLoadingCollections}
          collectionError={collectionError}
          onRefreshCollections={onRefreshCollections}
          onAddCollection={onAddCollection}
          onImportCollections={onImportCollections}
          onUpdateCollection={onUpdateCollection}
          onToggleCollectionStatus={onToggleCollectionStatus}
          onDeleteCollection={onDeleteCollection}
        />
      )}

      {activeMenu === 'peminjaman-buku' && (
        <PeminjamanBuku
          currentUser={currentUser}
          collections={collections}
          loans={loans}
        />
      )}

      {activeMenu === 'pengembalian-buku' && (
        <PengembalianBuku currentUser={currentUser} />
      )}
    </div>
  );
}
