import { useEffect, useRef, useState } from "react";
import { store, mmss } from "./api.js";

export default function Quiz({ info, onSubmit, busy }) {
  const { questions } = info;
  const [answers, setAnswers] = useState(() => store.get("quizAnswers") || Array(questions.length).fill(null));
  const [i, setI] = useState(0);
  const [end] = useState(() => Date.now() + info.secondsLeft * 1000);
  const [left, setLeft] = useState(info.secondsLeft);
  const sent = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500);
    return () => clearInterval(t);
  }, [end]);
  useEffect(() => {
    if (left === 0 && !sent.current) { sent.current = true; onSubmit(answers); }
  }, [left]);

  const choose = n => {
    const next = answers.map((a, k) => (k === i ? n : a));
    setAnswers(next); store.set("quizAnswers", next);
  };
  const finish = () => {
    const blank = answers.filter(a => a === null).length;
    if (confirm(blank ? `${blank} question(s) unanswered. Submit anyway?` : "Submit the quiz?")) onSubmit(answers);
  };
  const last = i === questions.length - 1;

  return (
    <>
      <div className="row between"><b>Question {i + 1} of {questions.length}</b><span className={"timer" + (left < 60 ? " low" : "")}>⏱ {mmss(left)}</span></div>
      <div className="bar"><div style={{ width: `${(i + 1) / questions.length * 100}%` }} /></div>
      <h2>{questions[i].q}</h2>
      <div className="options">
        {questions[i].options.map((o, n) => (
          <button key={o} className={"opt" + (answers[i] === n ? " sel" : "")} onClick={() => choose(n)} disabled={left === 0}><b>{"ABCD"[n]}</b>{o}</button>
        ))}
      </div>
      <div className="palette">
        {questions.map((_, k) => <button key={k} className={(answers[k] !== null ? "ans " : "") + (k === i ? "cur" : "")} onClick={() => setI(k)}>{k + 1}</button>)}
      </div>
      <div className="row">
        <button className="ghost" onClick={() => setI(i - 1)} disabled={i === 0}>← Previous</button>
        {!last && <button onClick={() => setI(i + 1)}>Next →</button>}
        {(last || left === 0) && <button className="green" onClick={finish} disabled={busy}>{busy ? "Submitting..." : "Final Submit"}</button>}
      </div>
    </>
  );
}
