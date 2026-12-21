import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ClipboardCheckIcon,
  PackagePlusIcon,
  PencilIcon,
  PlusIcon,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge, type StatusTone } from "~/shared/ui/status-badge";
import { historyKindLabels, type InventoryHistoryKind } from "../labels";

const KINDS: Record<InventoryHistoryKind, { icon: LucideIcon; tone: StatusTone }> = {
  CADASTRO: { icon: PlusIcon, tone: "neutral" },
  ALTERACAO: { icon: PencilIcon, tone: "neutral" },
  DESATIVACAO: { icon: ArchiveIcon, tone: "neutral" },
  REATIVACAO: { icon: ArchiveRestoreIcon, tone: "neutral" },
  SALDO_INICIAL: { icon: PackagePlusIcon, tone: "success" },
  ENTRADA: { icon: ArrowDownToLineIcon, tone: "success" },
  SAIDA: { icon: ArrowUpFromLineIcon, tone: "info" },
  AJUSTE: { icon: ClipboardCheckIcon, tone: "neutral" },
};

/** O tipo de uma ocorrência. Verde entrou, azul saiu; o nome e o ícone dizem o mesmo sem depender da cor. */
export function HistoryKindBadge({ kind }: { kind: InventoryHistoryKind }) {
  const { icon: Icon, tone } = KINDS[kind];

  return (
    <StatusBadge tone={tone}>
      <Icon aria-hidden="true" />
      {historyKindLabels[kind]}
    </StatusBadge>
  );
}
