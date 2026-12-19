export default function Home() {
  return (
    <main>
      <p>PromptWars / Main challenge</p>
      <div>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <ellipse
              key={i}
              cx="100"
              cy="58"
              rx="20"
              ry="54"
              transform={`rotate(${i * 15} 100 100)`}
            />
          ))}
        </svg>
        <h1>
          Build in
          <br />
          progress.
        </h1>
      </div>
      <footer>
        Development preview <span>01 / Foundation</span>
      </footer>
    </main>
  );
}
