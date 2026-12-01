import { RequirePermission } from "~/features/access/guards";
import { SEE_INVENTORY } from "~/features/access/permissions";
import { ConsumptionReport } from "~/features/inventory/components/consumption-report";

/** O relatório de consumo do estoque (`/admin/almoxarifado/relatorio`, spec 002): só consulta. */
export default function AdminAlmoxarifadoRelatorio() {
  return (
    <RequirePermission permission={SEE_INVENTORY}>
      <ConsumptionReport />
    </RequirePermission>
  );
}
