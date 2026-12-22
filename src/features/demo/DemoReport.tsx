import { ReportView } from '../report/ReportView';
import { useDemo } from './data';

export default function DemoReport() {
  const demo = useDemo();
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Weekly report</h1>
      <p className="text-slate-700">
        A sample week for {demo.childName}. Every Sunday evening your own board makes one like this.
      </p>
      <ReportView data={demo.report} noteIsExample />
      <p className="text-sm text-slate-700 print:hidden">
        This visit: {demo.usage.taps} taps and {demo.usage.sentences} sentences. They stay in this
        tab only and are not saved.
      </p>
    </section>
  );
}
