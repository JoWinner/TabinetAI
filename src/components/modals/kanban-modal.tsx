import useModal from "@/hooks/use-modal";

import Modal from "@/components/ui/modal";
import KanbanBoard from "@/components/kanban-board";
import { useEffect, useState } from 'react';
import { useMaster } from '@/master/context';
import { getTabColumnBoards, getTaskColumns } from '@/data/IPCMessages';
import type { TabColumnBoard, TaskColumn } from '@/types/tabinet';

const KanbanModal = () => {
  const { isOpen, onClose, type } = useModal();
  const {state}=useMaster();
  const [goalId,setGoalId]=useState<string|null>(state.id||null);
  const [savedBoards,setSavedBoards]=useState<{id:string;title:string}[]>([]);
  useEffect(()=>{
    if(!isOpen||type!=='openKanban')return;
    setGoalId(state.id||null);
    let active=true;
    Promise.all([getTabColumnBoards(),getTaskColumns()]).then(([boards,columns]:[TabColumnBoard[],TaskColumn[]])=>{
      const goals=new Map<string,string>();
      for(const board of boards)if(board.goalId)goals.set(board.goalId,board.name);
      for(const column of columns)if(column.goalId&&!goals.has(column.goalId))goals.set(column.goalId,'Earlier goal');
      if(active)setSavedBoards([...goals].map(([id,title])=>({id,title})));
    }).catch(()=>{});
    return()=>{active=false;};
  },[isOpen,type,state.id]);
  const goals=new Map(savedBoards.map(goal=>[goal.id,goal.title]));
  for(const goal of state.goals??[])goals.set(goal.id,goal.title);
  if(state.id)goals.set(state.id,state.plan?.title||state.messages.find(message=>message.actor==='You')?.text.slice(0,100)||'New goal');

  if (type !== "openKanban" || !isOpen) {
    return null;
  }

  return (
    <Modal open={isOpen} onClose={onClose} title="Your board">
      <div className="tabinet-kanban"><h2>Your board</h2><p>Each goal keeps its own tasks and findings.</p>
        <label className="flex items-center gap-3 my-4">Goal
          <select aria-label="Goal board" className="kanban-goal-select rounded-md border border-input bg-background px-3 py-2 text-sm max-w-[32rem]" value={goalId??''} onChange={event=>setGoalId(event.target.value||null)}>
            {[...goals].map(([id,title])=><option key={id} value={id}>{title}</option>)}
            <option value="">Personal &amp; earlier tasks</option>
          </select>
        </label>
        <KanbanBoard key={goalId??'personal'} goalId={goalId} />
      </div>
    </Modal>
  );
};

export default KanbanModal;
