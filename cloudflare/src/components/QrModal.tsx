import QrPanel from './QrPanel';
import { Modal } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
  slug: string;
  name: string;
  dark?: boolean;
}

export default function QrModal({ open, onClose, slug, name, dark }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Share my card" dark={dark}>
      <QrPanel slug={slug} name={name} dark={dark} />
    </Modal>
  );
}
