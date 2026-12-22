export interface SampleGame {
  id: string;
  label: string;
  subtitle: string;
  pgn: string;
}

export const SAMPLE_GAMES: SampleGame[] = [
  {
    id: 'opera-game',
    label: 'The Opera Game (1858)',
    subtitle: 'Paul Morphy vs. Duke Karl & Count Isouard',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[Round "?"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2690"]
[BlackElo "1800"]
[Result "1-0"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'kasparov-topalov',
    label: "Kasparov's Immortal (1999)",
    subtitle: 'Garry Kasparov vs. Veselin Topalov',
    pgn: `[Event "Hoogovens Group A"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[Round "4"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[WhiteElo "2812"]
[BlackElo "2700"]
[Result "1-0"]
[ECO "B07"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 1-0`,
  },
  {
    id: 'club-tactics',
    label: 'Club Tactical Rollercoaster',
    subtitle: 'Dramatic Italian Game with blunders & tactics',
    pgn: `[Event "Online Rapid"]
[Site "Chess.com"]
[Date "2026.12.01"]
[White "Alex_Knight"]
[Black "Maya_Rook"]
[WhiteElo "1480"]
[BlackElo "1510"]
[Result "1-0"]
[ECO "C55"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nce7 9. d4 c6 10. O-O exd4 11. Re1+ Kd7 12. Nxd5 Nxd5 13. Bxd5 cxd5 14. Qxd5+ Kc7 15. Bf4+ Bd6 16. Re7+ Qxe7 17. Bxd6+ Qxd6 18. Qf7+ Bd7 19. Qc4+ Qc6 20. Qxd4 Rae8 21. Rd1 Re7 22. Qxa7 Rhe8 23. Qa5+ Kb8 24. h3 Re1+ 25. Rxe1 Rxe1+ 26. Qxe1 1-0`,
  },
];
