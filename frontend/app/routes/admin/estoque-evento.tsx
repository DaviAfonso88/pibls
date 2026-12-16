import { useParams } from "react-router";
import { useAuth } from "~/features/access/auth-context";
import { RequirePermission } from "~/features/access/guards";
import { READ_REGISTRATIONS } from "~/features/access/permissions";
import { PartyStockPage } from "~/features/events/components/admin/party-stock-page";
import { usePublicSettings } from "~/shared/site/settings";
import { LoadingBlock } from "~/shared/ui/loading-block";
import AdminNotFound from "./not-found";

/**
 * Estoque de uma confraternização (`/admin/eventos/:id/estoque`; ADR-031). Com a flag `features.events` desligada a tela
 * não existe (404, como a API). Ver pede a permissão de ler inscritos (a lista traz nomes e telefones); "Reabastecer" só
 * aparece para quem altera o evento, e o servidor confere as duas. O `key` troca a tela inteira ao mudar de evento.
 */
export default function AdminEstoqueEvento() {
  const { id } = useParams();
  const { user } = useAuth();
  const { settings } = usePublicSettings();

  const eventId = Number(id);
  if (user === null || !Number.isInteger(eventId) || eventId < 1) return <AdminNotFound />;

  if (settings === undefined) return <LoadingBlock count={3} className="mx-auto max-w-6xl" />;
  if (!settings.features.events) return <AdminNotFound />;

  return (
    <RequirePermission permission={READ_REGISTRATIONS}>
      <PartyStockPage key={eventId} eventId={eventId} />
    </RequirePermission>
  );
}
