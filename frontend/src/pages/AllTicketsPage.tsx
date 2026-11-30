import { TicketListView } from '../components/tickets/TicketListView';
import { PageHeader } from '../components/ui/Card';

export default function AllTicketsPage() {
  return (
    <>
      <PageHeader title="All tickets" description="Search, filter and manage every support ticket." />
      <TicketListView scope="all" showAssigneeFilter />
    </>
  );
}
