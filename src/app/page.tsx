import source from '../../service-usage.json';
import { detectAttentionServices, loadRecords } from '@/lib/service-data';
import Dashboard from '@/components/dashboard';

export default function Home() {
  const { records, quality } = loadRecords(source);
  const attention = detectAttentionServices(records);
  return <Dashboard records={records} quality={quality} attention={attention} />;
}
