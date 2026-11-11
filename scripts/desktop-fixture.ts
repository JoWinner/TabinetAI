import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Only this test-owned process is controlled by desktop acceptance checks.
const fixture = String.raw`
using System;
using System.Windows.Forms;
public static class Fixture {
 [STAThread] public static void Main() {
  var form=new Form { Text=Environment.GetEnvironmentVariable("TABINET_FIXTURE_TITLE"), Width=470, Height=350, ShowInTaskbar=false };
  var input=new TextBox { Name="checkInput", AccessibleName="Fixture input", Text="PRIVATE_EDIT_VALUE", Left=10, Top=10, Width=200 };
  var password=new TextBox { Name="checkPassword", UseSystemPasswordChar=true, Text="PRIVATE_PASSWORD", Left=230, Top=10, Width=180 };
  var result=new Label { Text="Not applied", Left=10, Top=45, Width=400 };
  var button=new Button { Text="Apply fixture", Left=10, Top=75, Width=150 };
  button.Click+=(sender,args)=>{ result.Text="Applied: "+input.Text; };
  var list=new ListBox { Name="checkChoice", AccessibleName="Fixture choices", Left=10, Top=115, Width=300, Height=90 };
  for(int i=0;i<60;i++) list.Items.Add("Choice "+i);
  list.SelectedIndexChanged+=(sender,args)=>{ result.Text="Selected: "+list.SelectedItem; };
  var timer=new Timer { Interval=50 };
  timer.Tick+=(sender,args)=>{ if(list.SelectedIndex>=0) result.Text="Selected: "+list.SelectedItem; }; timer.Start();
  var replace=new Button { Text="Replace fixture control", Left=10, Top=225, Width=200 };
  replace.Click+=(sender,args)=>{ form.Controls.Remove(button); button.Dispose(); var replacement=new Button { Text="Apply fixture", Left=10, Top=75, Width=150 }; form.Controls.Add(replacement); };
  form.Controls.AddRange(new Control[]{input,password,result,button,list,replace});
  Application.Run(form);
 }
}
`;

export async function startDesktopFixture() {
  const directory = await mkdtemp(path.join(tmpdir(), 'tabinet-native-fixture-'));
  const title = `Tabinet desktop check fixture ${randomUUID()}`;
  const compileFile = path.join(directory, 'compile.ps1');
  await writeFile(path.join(directory, 'fixture.cs'), fixture, 'utf8');
  await writeFile(compileFile, "$ErrorActionPreference='Stop'\nAdd-Type -Path (Join-Path $PSScriptRoot 'fixture.cs') -OutputAssembly (Join-Path $PSScriptRoot 'fixture.exe') -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing\n", 'utf8');
  const compiler = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', compileFile], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let error = '';
  compiler.stderr.on('data', data => { error += String(data); });
  await new Promise<void>((resolve, reject) => { compiler.once('error', reject); compiler.once('exit', code => code === 0 ? resolve() : reject(Error(`Fixture compilation failed: ${error}`))); });
  const child = spawn(path.join(directory, 'fixture.exe'), [], { env: { ...process.env, TABINET_FIXTURE_TITLE: title }, windowsHide: true, stdio: 'ignore' });
  return {
    title, child,
    async stop() {
      if (child.exitCode === null && child.signalCode === null) { child.kill(); await new Promise<void>(resolve => child.once('exit', () => resolve())); }
      const resolved = path.resolve(directory);
      if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('tabinet-native-fixture-')) await rm(resolved, { recursive: true, force: true });
    },
  };
}
