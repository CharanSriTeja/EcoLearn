import React, { useEffect, useState } from 'react';
import { Award, Leaf, Sparkles } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Meter,
  Modal,
  PageHeader,
  Skeleton,
  Spinner,
  Table,
  Tabs,
} from '../components/ui';

const LIGHT_SWATCHES = [
  { name: 'bg', hex: '#F4F8F5', cls: 'bg-[#F4F8F5] text-[#0F1F17] border-[#CBD8D0]' },
  { name: 'surface', hex: '#FFFFFF', cls: 'bg-[#FFFFFF] text-[#0F1F17] border-[#CBD8D0]' },
  { name: 'surface-muted', hex: '#E8F0EA', cls: 'bg-[#E8F0EA] text-[#0F1F17] border-[#CBD8D0]' },
  { name: 'primary', hex: '#047857', cls: 'bg-[#047857] text-[#FFFFFF] border-transparent' },
  { name: 'accent', hex: '#0369A1', cls: 'bg-[#0369A1] text-[#FFFFFF] border-transparent' },
  { name: 'success', hex: '#15803D', cls: 'bg-[#15803D] text-[#FFFFFF] border-transparent' },
  { name: 'warning', hex: '#B45309', cls: 'bg-[#B45309] text-[#FFFFFF] border-transparent' },
  { name: 'danger', hex: '#B91C1C', cls: 'bg-[#B91C1C] text-[#FFFFFF] border-transparent' },
  { name: 'info', hex: '#0E7490', cls: 'bg-[#0E7490] text-[#FFFFFF] border-transparent' },
];

const DARK_SWATCHES = [
  { name: 'bg', hex: '#0B1410', cls: 'bg-[#0B1410] text-[#ECFDF5] border-[#263E33]' },
  { name: 'surface', hex: '#12201A', cls: 'bg-[#12201A] text-[#ECFDF5] border-[#263E33]' },
  { name: 'surface-muted', hex: '#1A2D24', cls: 'bg-[#1A2D24] text-[#ECFDF5] border-[#263E33]' },
  { name: 'primary', hex: '#34D399', cls: 'bg-[#34D399] text-[#052E1F] border-transparent' },
  { name: 'accent', hex: '#38BDF8', cls: 'bg-[#38BDF8] text-[#082F49] border-transparent' },
  { name: 'success', hex: '#4ADE80', cls: 'bg-[#4ADE80] text-[#052E16] border-transparent' },
  { name: 'warning', hex: '#FBBF24', cls: 'bg-[#FBBF24] text-[#291802] border-transparent' },
  { name: 'danger', hex: '#F87171', cls: 'bg-[#F87171] text-[#450A0A] border-transparent' },
  { name: 'info', hex: '#22D3EE', cls: 'bg-[#22D3EE] text-[#083344] border-transparent' },
];

const SAMPLE_COLUMNS = [
  { key: 'student', label: 'Student' },
  { key: 'band', label: 'Band' },
  { key: 'points', label: 'Eco Points', align: 'right' },
];

const SAMPLE_ROWS = [
  { id: '1', student: 'Ananya Rao', band: 'Explorer', points: '1,240' },
  { id: '2', student: 'Vikram Sharma', band: 'Achiever', points: '980' },
  { id: '3', student: 'Priya Nair', band: 'Innovator', points: '1,510' },
];

export default function StyleGuide() {
  const [modalOpen, setModalOpen] = useState(false);
  const [inputVal, setInputVal] = useState('');
  const [loadingBtn, setLoadingBtn] = useState(false);

  useEffect(() => {
    document.title = 'Design System Styleguide (Dev) | EcoLearn';
  }, []);

  const triggerLoading = () => {
    setLoadingBtn(true);
    setTimeout(() => setLoadingBtn(false), 900);
  };

  return (
    <div className="min-h-dvh bg-bg text-text">
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Dev-only route (import.meta.env.DEV)"
          title="EcoLearn Design System — Canopy & River"
          subtitle="All tokens follow OS prefers-color-scheme automatically. Below are live token primitives plus static light & dark reference swatches."
          actions={
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Sample Modal
            </Button>
          }
        />

        {/* 1. Light & Dark Token Swatches */}
        <section aria-labelledby="tokens-heading" className="space-y-4">
          <h2 id="tokens-heading" className="m-0 text-xl font-bold">
            1. Colour Tokens (Light &amp; Dark)
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="space-y-3">
              <h3 className="m-0 text-base font-bold">Light Mode Tokens</h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {LIGHT_SWATCHES.map((s) => (
                  <div key={s.name} className={`rounded-control border p-3 ${s.cls}`}>
                    <div className="text-xs font-bold">{s.name}</div>
                    <div className="font-mono text-xs opacity-90">{s.hex}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3 bg-[#0B1410] text-[#ECFDF5] border-[#263E33]">
              <h3 className="m-0 text-base font-bold text-[#ECFDF5]">Dark Mode Tokens</h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {DARK_SWATCHES.map((s) => (
                  <div key={s.name} className={`rounded-control border p-3 ${s.cls}`}>
                    <div className="text-xs font-bold">{s.name}</div>
                    <div className="font-mono text-xs opacity-90">{s.hex}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* 2. Typography & Script Samples */}
        <section aria-labelledby="type-heading" className="space-y-4">
          <h2 id="type-heading" className="m-0 text-xl font-bold">
            2. Typography &amp; Multilingual Line-Height
          </h2>
          <Card className="space-y-3">
            <p className="m-0 text-2xl font-bold">Heading 2XL — Learn. Play. Act.</p>
            <p className="m-0 text-base">
              English body (16px, line-height 1.5): Track water, biodiversity, and climate impact across Indian schools.
            </p>
            <p lang="te" className="m-0 text-base">
              తెలుగు (16px, line-height 1.6): పర్యావరణ పరిరక్షణ కోసం ప్రతి విద్యార్థి భాగస్వామ్యం అవసరం.
            </p>
            <p lang="hi" className="m-0 text-base">
              हिन्दी (16px, line-height 1.6): पर्यावरण संरक्षण के लिए हर विद्यार्थी की भागीदारी ज़रूरी है।
            </p>
          </Card>
        </section>

        {/* 3. Buttons & Badges */}
        <section aria-labelledby="buttons-heading" className="space-y-4">
          <h2 id="buttons-heading" className="m-0 text-xl font-bold">
            3. Buttons &amp; Badges (44px Touch Targets)
          </h2>
          <Card className="space-y-5">
            <div className="flex flex-wrap gap-3">
              <Button variant="primary">Primary Action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="primary" loading={loadingBtn} onClick={triggerLoading}>
                {loadingBtn ? 'Saving...' : 'Test Loading'}
              </Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="neutral">Neutral</Badge>
              <Badge tone="primary" icon={<Leaf size={12} />}>Explorer Band</Badge>
              <Badge tone="accent" icon={<Sparkles size={12} />}>Daily Challenge</Badge>
              <Badge tone="success" icon={<Award size={12} />}>Verified</Badge>
              <Badge tone="warning">Due Today</Badge>
              <Badge tone="danger">Overdue</Badge>
              <Badge tone="info">New Task</Badge>
            </div>
          </Card>
        </section>

        {/* 4. Inputs & Band Personality */}
        <section aria-labelledby="inputs-heading" className="space-y-4">
          <h2 id="inputs-heading" className="m-0 text-xl font-bold">
            4. Inputs &amp; Band Tokens
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-4">
              <Input
                label="Student Name"
                placeholder="Enter full name"
                required
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                hint="Shown on your class leaderboard."
              />
              <Input
                label="Eco Points"
                type="number"
                defaultValue="150"
                error="Value must be between 1 and 100."
              />
              <Input as="select" label="Education Band" defaultValue="explorer">
                <option value="explorer">Explorer (Classes 5–8)</option>
                <option value="achiever">Achiever (Classes 9–12)</option>
                <option value="innovator">Innovator (Diploma / B.Tech)</option>
              </Input>
            </Card>

            <Card data-band="explorer" className="space-y-4">
              <Badge tone="primary" icon={<Leaf size={12} />}>data-band=&quot;explorer&quot;</Badge>
              <p className="m-0 text-sm text-text-muted">
                Explorer containers inherit rounder `--radius-card` (1.25rem) and `--radius-control` (1rem) tokens without changing logic.
              </p>
              <Meter label="Weekly Eco Goal" value={68} valueText="68 / 100 pts" tone="primary" />
              <Meter label="Aquifer Reserve" value={32} valueText="32% (Low)" tone="warning" />
            </Card>
          </div>
        </section>

        {/* 5. Alerts, Spinner & Skeleton */}
        <section aria-labelledby="feedback-heading" className="space-y-4">
          <h2 id="feedback-heading" className="m-0 text-xl font-bold">
            5. Alerts, Spinner &amp; Skeleton
          </h2>
          <div className="space-y-3">
            <Alert tone="info" title="Info">Syncs automatically when online.</Alert>
            <Alert tone="success" title="Task Verified">You earned 50 Eco Points.</Alert>
            <Alert tone="warning" title="Due Soon">Submit your rainwater audit before 6 PM.</Alert>
            <Alert tone="danger" title="Submission Failed">Could not reach the server. Please try again.</Alert>
          </div>
          <Card className="flex flex-wrap items-center gap-6">
            <Spinner size="md" label="Loading content" />
            <div className="flex-1 min-w-48 space-y-2">
              <Skeleton variant="heading" />
              <Skeleton variant="line" />
            </div>
          </Card>
        </section>

        {/* 6. Tabs, Table & EmptyState */}
        <section aria-labelledby="data-heading" className="space-y-4">
          <h2 id="data-heading" className="m-0 text-xl font-bold">
            6. Tabs, Responsive Table &amp; EmptyState
          </h2>
          <Card>
            <Tabs
              label="Styleguide data views"
              items={[
                {
                  id: 'table',
                  label: 'Leaderboard Table',
                  content: (
                    <Table
                      caption="Sample class rankings"
                      columns={SAMPLE_COLUMNS}
                      rows={SAMPLE_ROWS}
                    />
                  ),
                },
                {
                  id: 'empty',
                  label: 'Empty State',
                  content: (
                    <EmptyState
                      icon={<Leaf size={24} />}
                      title="No tasks assigned yet"
                      description="Check back soon or start a quick environmental game."
                      action={<Button variant="primary">Explore Games</Button>}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </section>
      </main>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        closeOnEscape
        title="Sample Accessible Modal"
        description="Focus moves inside on open, traps Tab navigation, and returns on close."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm sm:text-base text-text-muted">
          Modal content inherits surface, border, and dark-mode tokens automatically.
        </p>
      </Modal>
    </div>
  );
}
