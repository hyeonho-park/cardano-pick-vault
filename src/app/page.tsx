import { MarketBoard } from '@/features/markets/components/MarketBoard';
import { sampleMarkets } from '@/features/markets/sample-data';
import { WalletConnect } from '@/features/wallet/components/WalletConnect';

export default function HomePage() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Cardano Preview MVP</p>
          <h1>Outcome Draw Escrow</h1>
        </div>
        <WalletConnect />
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Outcome escrow + participation prize draw</p>
          <h2>조건부 예치와 참여 보상을 하나의 투명한 Cardano 흐름으로.</h2>
          <p>
            DAO 투표, 오픈소스 마일스톤, 커뮤니티 예측 이벤트에 맞춘
            sponsor-funded reward escrow입니다. paid lottery가 아니라 참여
            보상형 outcome tool로 시작합니다.
          </p>
        </div>
        <div className="hero-panel" aria-label="MVP flow">
          <div className="flow-step">Creator opens proposal</div>
          <div className="flow-step">Sponsor funds prize</div>
          <div className="flow-step">Deposit into any option</div>
          <div className="flow-step">Oracle resolves</div>
          <div className="flow-step">Claim outcome + draw prize</div>
        </div>
      </section>

      <MarketBoard markets={sampleMarkets} />
    </main>
  );
}
