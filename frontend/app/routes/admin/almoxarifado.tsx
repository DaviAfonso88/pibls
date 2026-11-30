import { useAuth } from "~/features/access/auth-context";
import { RequirePermission } from "~/features/access/guards";
import { SEE_INVENTORY } from "~/features/access/permissions";
import { ItemList } from "~/features/inventory/components/item-list";

/** A lista do almoxarifado (`/admin/almoxarifado`, spec 002): vê quem consulta ou gerencia o estoque. */
export default function AdminAlmoxarifado() {
  const { can } = useAuth();

  return (
    <RequirePermission permission={SEE_INVENTORY}>
      <ItemList canWrite={can("estoque.write")} />
    </RequirePermission>
  );
}
