import { CreateMarketForm } from '@/features/markets/components/CreateMarketForm';
import { WalletConnect } from '@/features/wallet/components/WalletConnect';

export default function NewMarketPage() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Market setup</p>
          <h1>Create outcome escrow</h1>
        </div>
        <div className="topbar-actions">
          <a className="ghost-button" href="/">
            Back
          </a>
          <WalletConnect />
        </div>
      </header>

      <section className="form-layout">
        <div>
          <p className="eyebrow">Sponsor-funded draw</p>
          <h2>시장 조건과 보상 풀을 먼저 고정합니다.</h2>
          <p>
            MVP에서는 생성 폼을 typed draft로만 관리합니다. 다음 단계에서 이
            draft를 Lucid Evolution transaction builder에 연결합니다.
          </p>
        </div>
        <CreateMarketForm />
      </section>
    </main>
  );
}
