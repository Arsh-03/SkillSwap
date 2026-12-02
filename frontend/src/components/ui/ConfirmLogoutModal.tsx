import { LogOut, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmLogoutModalProps {
  open: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmLogoutModal({
  open,
  loading = false,
  onClose,
  onConfirm,
}: ConfirmLogoutModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Sign Out">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-[#FFE4E9] bg-[#FFF5F7] p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FF4D6D] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#1E1B18]">
              End your SkillSwap Street session?
            </p>
            <p className="text-xs leading-relaxed text-[#57534E]">
              This will revoke your active session on the server, sign out across
              open tabs, and return you to the login screen.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="flex-1 rounded-full border border-[#E7E5E4] bg-white py-2.5 text-xs font-bold text-[#57534E] hover:bg-[#F5F5F4] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FF4D6D] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#E11D48] disabled:opacity-60 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {loading ? 'Signing Out…' : 'Yes, Sign Out'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
