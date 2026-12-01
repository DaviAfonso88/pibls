import { useParams } from "react-router";
import { RequirePermission } from "~/features/access/guards";
import { ItemEdit, ItemForm } from "~/features/inventory/components/item-form";
import { ItemNotFound } from "~/features/inventory/components/item-load";

/**
 * Cadastro (`/admin/almoxarifado/novo`) e edição (`/admin/almoxarifado/:id/editar`) de um item (spec 002). O `key` troca
 * o formulário inteiro ao mudar de item, para o estado de um não vazar para o outro.
 */
export default function AdminAlmoxarifadoFormulario() {
  const { id: param } = useParams();
  const id = Number(param);

  return (
    <RequirePermission permission="estoque.write">
      {param === undefined ? (
        <ItemForm key="novo" item={null} />
      ) : Number.isInteger(id) && id > 0 ? (
        <ItemEdit key={id} id={id} />
      ) : (
        <ItemNotFound />
      )}
    </RequirePermission>
  );
}
