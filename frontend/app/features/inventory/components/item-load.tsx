import { Link } from "react-router";
import { buttonClassName } from "~/shared/ui/button-variants";
import { ErrorState } from "~/shared/ui/error-state";
import { inventoryMessages } from "../messages";

const { detail: text } = inventoryMessages;

/** O endereço aponta para um item que não existe (ou não é um número). */
export function ItemNotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-12">
      <title>{`${text.notFound} — Painel PIBLS`}</title>
      <h1 className="m-0 text-2xl font-extrabold text-balance">{text.notFound}</h1>
      <Link
        to="/admin/almoxarifado"
        className={buttonClassName({ size: "lg", className: "px-5 font-bold" })}
      >
        {text.backToList}
      </Link>
    </div>
  );
}

/** Falha ao carregar um item que não seja "não existe". */
export function ItemLoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div className="mx-auto max-w-xl py-12">
      <ErrorState
        headingLevel="h1"
        message={text.loadError}
        onRetry={onRetry}
        retrying={retrying}
      />
    </div>
  );
}
