import { StatusBadge } from "~/shared/ui/status-badge";
import { inventoryMessages } from "../messages";

/** O selo do item ativo que chegou ao estoque mínimo (BR-099): o texto diz o estado, a cor só reforça. */
export function RestockBadge() {
  return <StatusBadge tone="warning">{inventoryMessages.badges.restock}</StatusBadge>;
}
