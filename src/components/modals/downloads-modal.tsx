import useModal from '@/hooks/use-modal';

export const DownloadsModal = () => {
  const { isOpen, onClose, type } = useModal();

  if (type !== 'viewDownloads' || !isOpen) {
    return null;
  }

  return (
    <div>
      Downloads
      <button onClick={onClose}>Close</button>
    </div>
  );
};