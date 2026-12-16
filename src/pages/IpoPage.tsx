import { useNavigate } from 'react-router-dom';
import { Card } from '../components/ui';
import IpoListPicker from '../components/IpoListPicker';
import IpoTab from './analytics/IpoTab';
import { useAnalyticsData } from './analytics/useAnalyticsData';

/** Opens the Add Asset flow on this IPO (investor type already chosen), same as Wealth > Add > IPO. */
const addIpoUrl = (ipo: string, inv?: string) =>
  `/wealth?add=1&entry=asset&step=details&tab=assets&cat=equity&type=ipo_pre_ipo&ipo=${encodeURIComponent(ipo)}${inv ? `&inv=${inv}` : ''}`;

/** IPO body, rendered as the "IPO" tab of the Wealth page: Ongoing / Applied / Upcoming list, then your IPO scorecard. */
export default function IpoContent() {
  const navigate = useNavigate();
  const data = useAnalyticsData();
  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <IpoListPicker
          onPick={(e, investor) => navigate(addIpoUrl(e.symbol, investor))}
          onManual={() => navigate(addIpoUrl('manual'))}
        />
      </Card>
      {data.assets.some((a) => a.ipo) && <IpoTab data={data} />}
    </div>
  );
}
