import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Input } from "~/shared/ui/input";
import { NO_FILTERS, inventoryItemQuery, inventoryItemsQuery } from "../api";
import { inventoryMessages } from "../messages";

const { movements: text } = inventoryMessages;

const SEARCH_DELAY_MS = 300;

/** Compara nomes como o servidor busca: sem maiúsculas, acentos nem espaços sobrando. */
const comparable = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * O filtro por item das movimentações: a pessoa digita o nome e escolhe uma sugestão (`datalist`). O filtro só muda com um
 * nome completo (que é único, BR-090) ou com o campo vazio; um pedaço de nome não filtra e sai do campo ao perder o foco.
 */
export function ItemFilter({
  itemId,
  onSelect,
}: {
  itemId: number | null;
  onSelect: (itemId: number | null) => void;
}) {
  // `null`: o campo mostra o item escolhido; texto: o que a pessoa está digitando
  const [draft, setDraft] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const selected = useQuery({ ...inventoryItemQuery(itemId ?? 0), enabled: itemId !== null });
  const suggestions = useQuery(inventoryItemsQuery({ ...NO_FILTERS, status: "todos", search }));
  const options = suggestions.data?.data ?? [];
  const match =
    draft === null
      ? undefined
      : options.find((item) => comparable(item.name) === comparable(draft));
  const matchId = match?.id ?? null;
  const cleared = draft !== null && draft.trim() === "";

  // O item mudou por fora do campo (voltar do navegador, "Limpar filtros"): o texto digitado perde o sentido
  const [seenItemId, setSeenItemId] = useState(itemId);
  if (seenItemId !== itemId) {
    setSeenItemId(itemId);
    if (itemId === null || itemId !== matchId) setDraft(null);
  }

  useEffect(() => {
    const timer = setTimeout(() => setSearch(draft?.trim() ?? ""), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    if (cleared && itemId !== null) onSelect(null);
    else if (matchId !== null && matchId !== itemId) onSelect(matchId);
  }, [cleared, matchId]);

  const value = draft ?? (itemId === null ? "" : (selected.data?.name ?? ""));

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor="f-item" className="text-sm font-semibold">
        {text.item}
      </label>
      <Input
        id="f-item"
        name="item"
        list="f-item-opcoes"
        value={value}
        maxLength={120}
        autoComplete="off"
        aria-describedby="f-item-dica"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (!cleared && matchId === null) setDraft(null);
        }}
      />
      <datalist id="f-item-opcoes">
        {options.map((item) => (
          <option key={item.id} value={item.name} />
        ))}
      </datalist>
      <p id="f-item-dica" className="m-0 text-sm text-muted-foreground">
        {text.itemHint}
      </p>
    </div>
  );
}
