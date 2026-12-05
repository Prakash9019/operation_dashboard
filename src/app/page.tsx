import source from '../../service-usage.json';
import { loadRecords } from '@/lib/service-data';
import Dashboard from '@/components/dashboard';

export default function Home() {
  const { records, quality } = loadRecords(source);
  return <Dashboard records={records} quality={quality} />;
}
