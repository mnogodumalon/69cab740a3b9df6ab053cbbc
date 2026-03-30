import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import RegulatorienVerwaltungPage from '@/pages/RegulatorienVerwaltungPage';
import JahresComplianceReviewPage from '@/pages/intents/JahresComplianceReviewPage';
import BerichtspflichtTerminplanPage from '@/pages/intents/BerichtspflichtTerminplanPage';

export default function App() {
  return (
    <HashRouter>
      <ActionsProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<DashboardOverview />} />
            <Route path="regulatorien-verwaltung" element={<RegulatorienVerwaltungPage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="intents/jahres-compliance-review" element={<JahresComplianceReviewPage />} />
            <Route path="intents/berichtspflicht-terminplan" element={<BerichtspflichtTerminplanPage />} />
          </Route>
        </Routes>
      </ActionsProvider>
    </HashRouter>
  );
}
