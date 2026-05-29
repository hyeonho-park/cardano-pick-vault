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
            생성 폼은 market draft만 관리하고, datum 인코딩과 Lucid Evolution
            transaction builder는 escrow 서비스 경계 뒤에서 처리합니다.
          </p>
        </div>
        <CreateMarketForm />
      </section>
    </main>
  );
}
