import { PreviousYearPaper } from '../types/concept';

export const CURATED_PYQ_PAPERS: PreviousYearPaper[] = [
  {
    id: 'pyq-jee-main-2024-s1',
    title: 'JEE Main 2024 · Session 1 (Physics & Math)',
    exam: 'JEE Main',
    subject: 'All Subjects',
    year: '2024',
    shiftOrPaper: 'Jan 27 · Shift 1 Memory Set',
    questions: [
      {
        id: 'jee-2024-q1',
        difficulty: 'Application',
        subject: 'Physics',
        sourceTag: 'JEE Main 2024 · Jan 27 Shift 1 · Physics',
        question:
          'A projectile is launched with speed u at angle 60° above horizontal. What is the ratio of its kinetic energy at the highest point to its initial kinetic energy?',
        options: ['1 : 4', '1 : 2', '3 : 4', '1 : 3'],
        correctIndex: 0,
        hint: 'At maximum height, vertical velocity vanishes and only u cos(60°) remains.',
        explanation:
          'Kinetic energy is proportional to v^2. At the top, v = u cos 60° = u/2, so KE_top / KE_initial = (1/2)^2 = 1/4.',
      },
      {
        id: 'jee-2024-q2',
        difficulty: 'Concept Check',
        subject: 'Physics',
        sourceTag: 'JEE Main 2024 · Jan 27 Shift 1 · Physics',
        question:
          'Two concentric circular coils of radii R and 2R carry equal current I in opposite directions. What is the net magnetic field magnitude at their common center?',
        options: ['μ₀I / (4R)', 'μ₀I / (2R)', '3μ₀I / (4R)', 'μ₀I / (8R)'],
        correctIndex: 0,
        hint: 'Use B = μ₀I/(2r) for a circular loop and subtract opposite fields.',
        explanation:
          'B_inner = μ₀I/(2R) and B_outer = μ₀I/(4R) in the opposite sense. Subtracting gives μ₀I(1/2R - 1/4R) = μ₀I/(4R).',
      },
      {
        id: 'jee-2024-q3',
        difficulty: 'Application',
        subject: 'Chemistry',
        sourceTag: 'JEE Main 2024 · Jan 27 Shift 1 · Chemistry',
        question:
          'Which complex exhibits geometrical isomerism as well as square planar geometry?',
        options: ['[Pt(NH₃)₂Cl₂]', '[Ni(CO)₄]', '[Zn(NH₃)₂Cl₂]', '[Fe(CN)₆]³⁻'],
        correctIndex: 0,
        hint: 'Tetrahedral complexes like [Zn(NH₃)₂Cl₂] do not show cis-trans isomerism.',
        explanation:
          '[Pt(NH₃)₂Cl₂] is a dsp² square planar MA₂B₂ complex that exists as cis-platin and trans-platin isomers; tetrahedral Ni(0) and Zn(II) complexes cannot show geometrical isomerism.',
      },
      {
        id: 'jee-2024-q4',
        difficulty: 'Challenge',
        subject: 'Mathematics',
        sourceTag: 'JEE Main 2024 · Jan 27 Shift 1 · Mathematics',
        question:
          'The sum of the infinite geometric series 1 + 2/3 + 4/9 + 8/27 + … is equal to:',
        options: ['3', '2', '3/2', '9/4'],
        correctIndex: 0,
        hint: 'Identify first term a = 1 and common ratio r = 2/3, then use a / (1 - r).',
        explanation:
          'Here a = 1 and |r| = 2/3 < 1. The infinite sum is S = 1 / (1 - 2/3) = 1 / (1/3) = 3.',
      },
      {
        id: 'jee-2024-q5',
        difficulty: 'Challenge',
        subject: 'Physics',
        sourceTag: 'JEE Main 2024 · Jan 27 Shift 1 · Physics',
        question:
          'In Young’s double-slit experiment, if the slit separation is halved and the screen distance is doubled, the fringe width becomes:',
        options: ['4 times', '2 times', 'Half', 'Unchanged'],
        correctIndex: 0,
        hint: 'Write β = λD / d and substitute D′ = 2D, d′ = d/2.',
        explanation:
          'Fringe width β = λD/d. Doubling D gives a factor of 2 and halving d divides by 1/2, yielding β′ = 4(λD/d) = 4β.',
      },
    ],
  },
  {
    id: 'pyq-neet-2024-ug',
    title: 'NEET UG 2024 · Biology & Chemistry Core',
    exam: 'NEET',
    subject: 'All Subjects',
    year: '2024',
    shiftOrPaper: 'NEET UG 2024 · NCERT High-Yield',
    questions: [
      {
        id: 'neet-2024-q1',
        difficulty: 'Concept Check',
        subject: 'Biology',
        sourceTag: 'NEET UG 2024 · Biology',
        question:
          'In the lac operon of E. coli, when lactose is present, it binds to which molecule to induce transcription?',
        options: ['Repressor protein', 'RNA polymerase', 'Operator DNA', 'Promoter site'],
        correctIndex: 0,
        hint: 'Allolactose acts as an inducer by changing the conformation of a regulatory protein.',
        explanation:
          'Lactose (allolactose) binds to the repressor protein coded by the i gene, inactivating it so it cannot block the operator and RNA polymerase transcribes z, y, and a genes.',
      },
      {
        id: 'neet-2024-q2',
        difficulty: 'Concept Check',
        subject: 'Biology',
        sourceTag: 'NEET UG 2024 · Biology',
        question:
          'Which enzyme catalyzes the joining of Okazaki fragments during DNA replication on the lagging strand?',
        options: ['DNA ligase', 'DNA helicase', 'Topoisomerase', 'Primase'],
        correctIndex: 0,
        hint: 'Think of the molecular "glue" that seals phosphodiester nicks.',
        explanation:
          'DNA ligase seals the nicks between adjacent Okazaki fragments by forming phosphodiester bonds after RNA primers are replaced with DNA.',
      },
      {
        id: 'neet-2024-q3',
        difficulty: 'Application',
        subject: 'Chemistry',
        sourceTag: 'NEET UG 2024 · Chemistry',
        question:
          'Among the following, which molecule has zero dipole moment despite having polar bonds?',
        options: ['BF₃', 'NH₃', 'NF₃', 'H₂O'],
        correctIndex: 0,
        hint: 'Look for a symmetric trigonal planar geometry with no lone pair on the central atom.',
        explanation:
          'BF₃ is trigonal planar (sp²) with three identical B–F bond dipoles separated by 120°, which cancel symmetrically to yield zero net dipole moment.',
      },
      {
        id: 'neet-2024-q4',
        difficulty: 'Application',
        subject: 'Physics',
        sourceTag: 'NEET UG 2024 · Physics',
        question:
          'A body of mass 2 kg moves with velocity 3 m/s and collides head-on elastically with a stationary body of mass 2 kg. After collision, the velocity of the first body is:',
        options: ['0 m/s', '1.5 m/s', '3 m/s', '-3 m/s'],
        correctIndex: 0,
        hint: 'In an elastic head-on collision of equal masses, velocities are exchanged.',
        explanation:
          'For equal masses (m₁ = m₂) in a 1D elastic collision, the two bodies completely exchange velocities: the moving body stops (0 m/s) and the stationary one moves at 3 m/s.',
      },
      {
        id: 'neet-2024-q5',
        difficulty: 'Challenge',
        subject: 'Biology',
        sourceTag: 'NEET UG 2024 · Biology',
        question:
          'How many ATP and NADPH molecules are required to fix one molecule of CO₂ in the Calvin (C₃) cycle?',
        options: ['3 ATP and 2 NADPH', '2 ATP and 3 NADPH', '18 ATP and 12 NADPH', '2 ATP and 2 NADPH'],
        correctIndex: 0,
        hint: '18 ATP and 12 NADPH fix 6 CO₂ (one glucose); divide by 6.',
        explanation:
          'Fixing 6 CO₂ into one hexose consumes 18 ATP and 12 NADPH, which reduces to 3 ATP and 2 NADPH per single CO₂ molecule.',
      },
    ],
  },
  {
    id: 'pyq-upsc-2024-gs1',
    title: 'UPSC CSE Prelims 2024 · GS Paper I',
    exam: 'UPSC CSE',
    subject: 'All Subjects',
    year: '2024',
    shiftOrPaper: 'Prelims 2024 · GS-I',
    questions: [
      {
        id: 'upsc-2024-q1',
        difficulty: 'Application',
        subject: 'Polity',
        sourceTag: 'UPSC CSE Prelims 2024 · Polity',
        question:
          'Under the Constitution of India, which Constitutional Amendment introduced the Tenth Schedule (Anti-Defection Law)?',
        options: ['52nd Amendment Act, 1985', '42nd Amendment Act, 1976', '44th Amendment Act, 1978', '91st Amendment Act, 2003'],
        correctIndex: 0,
        hint: 'The 91st Amendment tightened it later, while a 1985 amendment originally inserted it.',
        explanation:
          'The 52nd Constitutional Amendment Act of 1985 added the Tenth Schedule laying down disqualification grounds on account of defection.',
      },
      {
        id: 'upsc-2024-q2',
        difficulty: 'Application',
        subject: 'Economy',
        sourceTag: 'UPSC CSE Prelims 2024 · Economy',
        question:
          'When the Reserve Bank of India raises the Cash Reserve Ratio (CRR), what is the immediate expected impact on commercial banks?',
        options: [
          'Lendable liquidity with banks decreases',
          'Banks earn higher interest on statutory reserves from RBI',
          'Money multiplier increases immediately',
          'Bank lending rates automatically fall',
        ],
        correctIndex: 0,
        hint: 'CRR is the share of NDTL that banks must park as cash with RBI without earning interest.',
        explanation:
          'A higher CRR locks more cash with the RBI (earning no interest), shrinking commercial banks’ excess reserves and tightening lendable credit supply.',
      },
      {
        id: 'upsc-2024-q3',
        difficulty: 'Concept Check',
        subject: 'Polity',
        sourceTag: 'UPSC CSE Prelims 2024 · Polity',
        question:
          'Who certifies whether a Bill introduced in the Lok Sabha is a Money Bill under Article 110?',
        options: [
          'Speaker of the Lok Sabha',
          'President of India',
          'Union Finance Minister',
          'Chairman of the Rajya Sabha',
        ],
        correctIndex: 0,
        hint: 'The decision of the Presiding Officer of the Lower House is final on this question.',
        explanation:
          'Under Article 110(3) of the Constitution, if any question arises whether a Bill is a Money Bill, the decision of the Speaker of the Lok Sabha is final.',
      },
      {
        id: 'upsc-2024-q4',
        difficulty: 'Challenge',
        subject: 'Geography & Env',
        sourceTag: 'UPSC CSE Prelims 2024 · Geography & Env',
        question:
          'Which pair of ocean current and coastal impact is correctly matched?',
        options: [
          'Humboldt (Peru) Current — Cold current creating arid Atacama conditions',
          'Kuroshio Current — Cold current off the east coast of Japan',
          'Benguela Current — Warm current along the west coast of South Africa',
          'Agulhas Current — Cold current in the Indian Ocean',
        ],
        correctIndex: 0,
        hint: 'Cold eastern boundary currents suppress convection and foster coastal deserts.',
        explanation:
          'The Humboldt (Peru) Current is a cold eastern boundary current along western South America that stabilizes air masses and sustains the arid Atacama Desert.',
      },
      {
        id: 'upsc-2024-q5',
        difficulty: 'Challenge',
        subject: 'History',
        sourceTag: 'UPSC CSE Prelims 2024 · History',
        question:
          'In the context of Indian freedom struggle, the Ilbert Bill controversy (1883) was directly concerned with:',
        options: [
          'Empowering Indian magistrates to try European British subjects',
          'Abolishing salt tax across British India',
          'Partitioning Bengal into two administrative provinces',
          'Introducing separate electorates in provincial councils',
        ],
        correctIndex: 0,
        hint: 'It occurred during Lord Ripon’s viceroyalty and sparked racial backlash from Anglo-Indians.',
        explanation:
          'Introduced during Lord Ripon’s tenure, the Ilbert Bill sought to remove the judicial disqualification preventing senior Indian magistrates from trying European British subjects.',
      },
    ],
  },
  {
    id: 'pyq-gate-2024-cs',
    title: 'GATE 2024 · Computer Science & IT',
    exam: 'GATE',
    subject: 'CS & IT',
    year: '2024',
    shiftOrPaper: 'GATE CS 2024 · Core',
    questions: [
      {
        id: 'gate-2024-q1',
        difficulty: 'Concept Check',
        subject: 'CS & IT',
        sourceTag: 'GATE CS 2024 · Algorithms',
        question:
          'What is the tightest worst-case time complexity of binary search on a sorted array of n elements?',
        options: ['Θ(log n)', 'Θ(n)', 'Θ(n log n)', 'Θ(1)'],
        correctIndex: 0,
        hint: 'Each comparison halves the active search interval.',
        explanation:
          'Binary search cuts the search range in half at every step, completing in at most ⌈log₂ n⌉ + 1 comparisons, which is Θ(log n).',
      },
      {
        id: 'gate-2024-q2',
        difficulty: 'Application',
        subject: 'CS & IT',
        sourceTag: 'GATE CS 2024 · Operating Systems',
        question:
          'Which CPU scheduling algorithm can suffer from the convoy effect when a CPU-bound process precedes short I/O-bound processes?',
        options: ['First-Come, First-Served (FCFS)', 'Shortest Remaining Time First (SRTF)', 'Round Robin with tiny quantum', 'Multilevel Feedback Queue'],
        correctIndex: 0,
        hint: 'Non-preemptive FIFO order forces short jobs to wait behind a single long burst.',
        explanation:
          'In FCFS, short processes queue behind one long CPU-intensive job, inflating average waiting time—known as the convoy effect.',
      },
      {
        id: 'gate-2024-q3',
        difficulty: 'Application',
        subject: 'CS & IT',
        sourceTag: 'GATE CS 2024 · DBMS',
        question:
          'A relation R with attributes {A, B, C, D} has candidate key AB and functional dependencies AB → C, B → D. Which normal form does R violate first?',
        options: ['2NF', '1NF', 'BCNF only', '3NF only'],
        correctIndex: 0,
        hint: 'Check if a non-prime attribute depends on only a proper subset of a candidate key.',
        explanation:
          'D is non-prime and depends only on B (a proper subset of candidate key AB). This partial dependency violates Second Normal Form (2NF).',
      },
      {
        id: 'gate-2024-q4',
        difficulty: 'Challenge',
        subject: 'CS & IT',
        sourceTag: 'GATE CS 2024 · Computer Networks',
        question:
          'In TCP, if the sender’s congestion window (cwnd) is 16 MSS and a timeout occurs while ssthresh was 32 MSS, what does ssthresh become under TCP Reno?',
        options: ['8 MSS', '16 MSS', '1 MSS', '32 MSS'],
        correctIndex: 0,
        hint: 'On packet loss, ssthresh is set to half of the current window before resetting cwnd to 1 MSS.',
        explanation:
          'In TCP Reno on timeout, ssthresh is updated to max(cwnd / 2, 2) = 16 / 2 = 8 MSS, and cwnd resets to 1 MSS for slow start.',
      },
      {
        id: 'gate-2024-q5',
        difficulty: 'Challenge',
        subject: 'Engg Mathematics',
        sourceTag: 'GATE CS 2024 · Engg Mathematics',
        question:
          'If a 3×3 real matrix A has eigenvalues 2, 3, and 5, what is the determinant of A⁻¹?',
        options: ['1 / 30', '30', '10', '1 / 10'],
        correctIndex: 0,
        hint: 'det(A) equals the product of eigenvalues, and det(A⁻¹) = 1 / det(A).',
        explanation:
          'det(A) = 2 × 3 × 5 = 30. Therefore, det(A⁻¹) = 1 / det(A) = 1 / 30.',
      },
    ],
  },
  {
    id: 'pyq-ssc-2024-t1',
    title: 'SSC CGL 2024 · Tier-I Quantitative & Reasoning',
    exam: 'SSC / Banking',
    subject: 'Quantitative Aptitude',
    year: '2024',
    shiftOrPaper: 'Tier-I Speed Drill',
    questions: [
      {
        id: 'ssc-2024-q1',
        difficulty: 'Concept Check',
        subject: 'Quantitative Aptitude',
        sourceTag: 'SSC CGL 2024 · Quantitative Aptitude',
        question:
          'If x + 1/x = 5, what is the value of x² + 1/x²?',
        options: ['23', '25', '27', '21'],
        correctIndex: 0,
        hint: 'Use the shortcut k² − 2.',
        explanation:
          'Squaring x + 1/x = 5 gives x² + 2 + 1/x² = 25, so x² + 1/x² = 25 − 2 = 23.',
      },
      {
        id: 'ssc-2024-q2',
        difficulty: 'Application',
        subject: 'Quantitative Aptitude',
        sourceTag: 'SSC CGL 2024 · Quantitative Aptitude',
        question:
          'A shopkeeper marks an article 40% above cost price and allows a 20% discount. What is his net profit percentage?',
        options: ['12%', '20%', '16%', '8%'],
        correctIndex: 0,
        hint: 'Apply successive percentage change: a + b + (ab)/100.',
        explanation:
          'Net change = +40 − 20 + (40 × −20)/100 = 20 − 8 = +12% profit.',
      },
      {
        id: 'ssc-2024-q3',
        difficulty: 'Application',
        subject: 'Quantitative Aptitude',
        sourceTag: 'SSC CGL 2024 · Quantitative Aptitude',
        question:
          'Pipe A fills a tank in 12 hours and Pipe B fills it in 15 hours. If both are opened together, in how many hours will the tank be full?',
        options: ['6 hours 40 minutes', '7 hours', '6 hours 30 minutes', '7 hours 20 minutes'],
        correctIndex: 0,
        hint: 'Take LCM(12, 15) = 60 units as total tank capacity.',
        explanation:
          'Efficiency of A = 5 units/hr, B = 4 units/hr. Together = 9 units/hr, so time = 60/9 = 20/3 hours = 6 hours 40 minutes.',
      },
      {
        id: 'ssc-2024-q4',
        difficulty: 'Concept Check',
        subject: 'Reasoning',
        sourceTag: 'SSC CGL 2024 · Reasoning',
        question:
          'Find the missing term in the series: 7, 13, 25, 49, 97, ?',
        options: ['193', '194', '191', '189'],
        correctIndex: 0,
        hint: 'Check ×2 − 1 at each step.',
        explanation:
          'Each term follows 2n − 1: 7×2−1=13, 13×2−1=25, 25×2−1=49, 49×2−1=97, so 97×2−1 = 193.',
      },
      {
        id: 'ssc-2024-q5',
        difficulty: 'Challenge',
        subject: 'General Awareness',
        sourceTag: 'SSC CGL 2024 · General Awareness',
        question:
          'Which Article of the Indian Constitution guarantees the Right to Constitutional Remedies, termed the "heart and soul" of the Constitution by Dr. B.R. Ambedkar?',
        options: ['Article 32', 'Article 21', 'Article 14', 'Article 226'],
        correctIndex: 0,
        hint: 'It falls under Part III (Fundamental Rights) and empowers the Supreme Court to issue writs.',
        explanation:
          'Article 32 grants citizens the right to move the Supreme Court directly for enforcement of Fundamental Rights via writs.',
      },
    ],
  },
  {
    id: 'pyq-olympiad-2023-ioqm',
    title: 'Olympiad 2023 · IOQM & NSEP Mixed Set',
    exam: 'Olympiad',
    subject: 'Mathematics',
    year: '2023',
    shiftOrPaper: '2023 Past Paper',
    questions: [
      {
        id: 'oly-2023-q1',
        difficulty: 'Application',
        subject: 'Mathematics',
        sourceTag: 'IOQM 2023 · Mathematics',
        question:
          'How many positive integers n ≤ 100 are divisible by neither 2 nor 5?',
        options: ['40', '45', '50', '35'],
        correctIndex: 0,
        hint: 'Every block of 10 consecutive integers contains φ(10) = 4 numbers coprime to 10.',
        explanation:
          'Since 100 = 10 × 10 and φ(10) = 10(1 − 1/2)(1 − 1/5) = 4, there are 10 × 4 = 40 integers coprime to 10.',
      },
      {
        id: 'oly-2023-q2',
        difficulty: 'Challenge',
        subject: 'Mathematics',
        sourceTag: 'IOQM 2023 · Mathematics',
        question:
          'What is the remainder when 3²⁰²³ is divided by 5?',
        options: ['2', '1', '3', '4'],
        correctIndex: 0,
        hint: 'Note that 3² ≡ −1 (mod 5), or cycle powers of 3 mod 5: 3, 4, 2, 1.',
        explanation:
          '3⁴ ≡ 1 (mod 5). Since 2023 = 4 × 505 + 3, 3²⁰²³ ≡ 3³ = 27 ≡ 2 (mod 5).',
      },
      {
        id: 'oly-2023-q3',
        difficulty: 'Application',
        subject: 'Physics',
        sourceTag: 'NSEP 2023 · Physics',
        question:
          'A uniform rod of length L and mass M is pivoted at one end and released from horizontal rest. What is its initial angular acceleration?',
        options: ['3g / (2L)', 'g / L', '2g / L', 'g / (2L)'],
        correctIndex: 0,
        hint: 'Use τ = Iα with τ = Mg(L/2) and I_end = ML²/3.',
        explanation:
          'Torque about the pivot is Mg(L/2) and moment of inertia is ML²/3, giving α = (MgL/2)/(ML²/3) = 3g/(2L).',
      },
      {
        id: 'oly-2023-q4',
        difficulty: 'Challenge',
        subject: 'Mathematics',
        sourceTag: 'IOQM 2023 · Mathematics',
        question:
          'If a + b + c = 0, what is the value of (a³ + b³ + c³) / (abc) for nonzero reals a, b, c?',
        options: ['3', '0', '1', '9'],
        correctIndex: 0,
        hint: 'Recall the identity a³ + b³ + c³ − 3abc = (a + b + c)(a² + b² + c² − ab − bc − ca).',
        explanation:
          'When a + b + c = 0, the right-hand side vanishes, so a³ + b³ + c³ = 3abc and the ratio equals 3.',
      },
      {
        id: 'oly-2023-q5',
        difficulty: 'Concept Check',
        subject: 'Chemistry',
        sourceTag: 'NSEC 2023 · Chemistry',
        question:
          'For an ideal gas undergoing a reversible isothermal expansion, which quantity is strictly zero?',
        options: ['ΔU (Change in internal energy)', 'Work done w', 'Heat absorbed q', 'ΔS (Entropy change)'],
        correctIndex: 0,
        hint: 'Internal energy U of an ideal gas depends exclusively on temperature T.',
        explanation:
          'For an ideal gas, U = f(T). Since temperature is constant in an isothermal process, ΔT = 0 implies ΔU = 0.',
      },
    ],
  },
];
