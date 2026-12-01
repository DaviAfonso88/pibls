import { useParams } from "react-router";
import { useAuth } from "~/features/access/auth-context";
import { RequirePermission } from "~/features/access/guards";
import { SEE_INVENTORY } from "~/features/access/permissions";
import { ItemDetail } from "~/features/inventory/components/item-detail";
import { ItemNotFound } from "~/features/inventory/components/item-load";

/** O item aberto (`/admin/almoxarifado/:id`, spec 002). */
export default function AdminAlmoxarifadoItem() {
  const id = Number(useParams().id);
  const { can } = useAuth();

  return (
    <RequirePermission permission={SEE_INVENTORY}>
      {Number.isInteger(id) && id > 0 ? (
        <ItemDetail key={id} id={id} canWrite={can("estoque.write")} />
      ) : (
        <ItemNotFound />
      )}
    </RequirePermission>
  );
}
