import { RequirePermission } from "~/features/access/guards";
import { SEE_INVENTORY } from "~/features/access/permissions";
import { MovementsList } from "~/features/inventory/components/movements-list";

/** As movimentações do estoque (`/admin/almoxarifado/movimentacoes`, spec 002): só consulta. */
export default function AdminAlmoxarifadoMovimentacoes() {
  return (
    <RequirePermission permission={SEE_INVENTORY}>
      <MovementsList />
    </RequirePermission>
  );
}
