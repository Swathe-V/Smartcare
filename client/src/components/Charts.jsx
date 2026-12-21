import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const TEAL = '#0e7c86', SKY = '#38a3d1', ROSE = '#e5484d', AMBER = '#e9a23b';
const axis = { fontSize: 11, fill: '#4a6570' };
const Box = ({ title, children }) => (
  <div className="card p-4"><p className="mb-3 text-sm font-bold">{title}</p><div className="h-56"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div></div>
);
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #c3e2e6', fontSize: 12 } };

export default function Charts({ data }) {
  const daily = data.daily;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Box title="Appointments by department">
        <BarChart data={data.byDepartment} layout="vertical" margin={{ left: 8, right: 12 }}>
          <CartesianGrid horizontal={false} stroke="#e2f1f3" /><XAxis type="number" tick={axis} allowDecimals={false} /><YAxis type="category" dataKey="department" width={112} tick={axis} />
          <Tooltip {...tip} /><Bar dataKey="count" name="Appointments" fill={TEAL} radius={[0, 4, 4, 0]} />
        </BarChart>
      </Box>
      <Box title="Daily appointment count">
        <LineChart data={daily} margin={{ right: 12 }}>
          <CartesianGrid vertical={false} stroke="#e2f1f3" /><XAxis dataKey="label" tick={axis} /><YAxis tick={axis} allowDecimals={false} />
          <Tooltip {...tip} /><Line type="monotone" dataKey="total" name="Appointments" stroke={TEAL} strokeWidth={2.5} dot={{ r: 3 }} />
        </LineChart>
      </Box>
      <Box title="Average waiting time (minutes)">
        <BarChart data={daily} margin={{ right: 12 }}>
          <CartesianGrid vertical={false} stroke="#e2f1f3" /><XAxis dataKey="label" tick={axis} /><YAxis tick={axis} />
          <Tooltip {...tip} /><Bar dataKey="avgWait" name="Avg wait (min)" fill={SKY} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Box>
      <Box title="No-shows per day">
        <BarChart data={daily} margin={{ right: 12 }}>
          <CartesianGrid vertical={false} stroke="#e2f1f3" /><XAxis dataKey="label" tick={axis} /><YAxis tick={axis} allowDecimals={false} />
          <Tooltip {...tip} /><Bar dataKey="noShow" name="No-shows" fill={ROSE} radius={[4, 4, 0, 0]} /><Bar dataKey="cancelled" name="Cancelled" fill={AMBER} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Box>
    </div>
  );
}
