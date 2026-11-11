import { createPortal } from "react-dom";
import { useMemo, useState, useEffect, useRef } from "react";

import { v4 as uuidv4 } from "uuid";
import { CopyPlusIcon } from "lucide-react";

import { SortableContext, arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { TaskColumn, Task } from "@/types/tabinet";
import TaskContainer from "./task-container";
import TaskCard from "./task-card";
import {
  getTaskColumns,
  getTasks,
  saveTask,
  deleteTask,
  updateTask,
  updateTaskOrder,
  saveTaskColumn,
  deleteTaskColumn,
  updateTaskColumn,
  updateKanbanBoardOrder,
} from "@/data/IPCMessages";
import { Button } from "./ui/button";

const defaultCols: TaskColumn[] = [];
const defaultTasks: Task[] = [];

function KanbanBoard({goalId=null}:{goalId?:string|null}) {
  const [error,setError]=useState('');
  const [taskColumn, setTaskColumns] = useState<TaskColumn[]>(defaultCols);

  const taskColumnId = useMemo(
    () => taskColumn.map((col) => col.id),
    [taskColumn]
  );

  const [tasks, setTasks] = useState<Task[]>(defaultTasks);
  const [activeTaskColumn, setActiveTaskColumn] = useState<TaskColumn | null>(
    null
  );
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const beforeDrag = useRef<Task[]>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 10,
      },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

    useEffect(() => {
    const refresh = () => Promise.all([getTaskColumns(goalId), getTasks(goalId)]).then(([columns, fetchedTasks]) => {
      setTaskColumns(columns);
      setTasks(fetchedTasks);
    });
    void refresh();
    return window.master.onWorkspace(refresh, 'board');
  }, [goalId]);

  // useEffect(() => {
  //   getTaskColumns().then(setTaskColumns);
  // }, []);

  // useEffect(() => {
  //   getTasks().then(setTasks);
  // }, []);

  return (
    <div data-goal-id={goalId??'personal'}
      className="
        m-auto flex  h-4/5 py-8 w-full items-center overflow-x-auto overflow-y-hidden"
    >
      {error&&<p role="alert" className="text-red-600">{error}</p>}
      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDragCancel={() => { setTasks(beforeDrag.current); setActiveTask(null); setActiveTaskColumn(null); }}
      >
        <div className="m-auto flex gap-4 min-h-16 min-w-16">
          <div className="flex gap-4">
            <SortableContext items={taskColumnId}>
              {taskColumn.map((col) => (
                <TaskContainer
                  key={col.id}
                  taskColumn={col}
                  deleteTaskColumn={handleDeleteTaskColumn}
                  updateTaskColumn={handleUpdateTaskColumn}
                  createTask={createTask}
                  deleteTask={handleDeleteTask}
                  updateTask={handleUpdateTask}
                  tasks={tasks.filter((task) => task.taskColumnId === col.id)}
                />
              ))}
            </SortableContext>
          </div>
          <Button
              onClick={() => {
                createNewTaskColumn();
              }}
              variant="secondary"
              size="icon"
              className="rounded-full"
              aria-label="Add board column"
              title="Add board column"
            >
              <CopyPlusIcon className="h-5 w-5" />
            </Button>
        </div>

        {createPortal(
          <DragOverlay>
            {activeTaskColumn && (
              <TaskContainer
                taskColumn={activeTaskColumn}
                deleteTaskColumn={handleDeleteTaskColumn}
                updateTaskColumn={handleUpdateTaskColumn}
                createTask={createTask}
                deleteTask={handleDeleteTask}
                updateTask={handleUpdateTask}
                tasks={tasks.filter(
                  (task) => task.taskColumnId === activeTaskColumn.id
                )}
              />
            )}
            {activeTask && (
              <TaskCard
                task={activeTask}
                deleteTask={handleDeleteTask}
                updateTask={handleUpdateTask}
              />
            )}
          </DragOverlay>,
          document.body
        )}
      </DndContext>
    </div>
  );

  function persist(work:Promise<unknown>) {
    void work.catch(async failure=>{
      setError(failure instanceof Error?failure.message:'The board could not be updated.');
      const [columns,currentTasks]=await Promise.all([getTaskColumns(goalId),getTasks(goalId)]);
      setTaskColumns(columns);setTasks(currentTasks);
    });
  }

  function createTask(taskColumnId: string) {
    const newTask: Task = {
      id: uuidv4(),
      taskColumnId: taskColumnId,
      content: `New task`,
      goalId:goalId??undefined,
    };

    persist(saveTask(newTask));
    setTasks([...tasks, newTask]);
  }

  function handleDeleteTask(id: string) {
    const newTasks = tasks.filter((task) => task.id !== id);

    persist(deleteTask(id,goalId));
    setTasks(newTasks);
  }

  function handleUpdateTask(id: string, taskColumnId: string, content: string) {
    const newTasks = tasks.map((task) => {
      if (task.id !== id) return task;
      return { ...task, taskColumnId, content };
    });

    persist(updateTask({ id: id, taskColumnId: taskColumnId, content,goalId:goalId??undefined }));
    setTasks(newTasks);
  }

  function createNewTaskColumn() {
    const taskColumnToAdd: TaskColumn = {
      id: uuidv4(),
      title: `Board title`,
      goalId:goalId??undefined,
    };

    persist(saveTaskColumn(taskColumnToAdd));
    setTaskColumns([...taskColumn, taskColumnToAdd]);
  }

  function handleDeleteTaskColumn(id: string) {
    const filteredTaskColumns = taskColumn.filter((col) => col.id !== id);

    persist(deleteTaskColumn(id.toString(),goalId));
    setTaskColumns(filteredTaskColumns);

    const newTasks = tasks.filter((t) => t.taskColumnId !== id);
    setTasks(newTasks);
  }

  function handleUpdateTaskColumn(id: string, title: string) {
    const newTaskColumns = taskColumn.map((col) => {
      if (col.id !== id) return col;
      return { ...col, title };
    });

    persist(updateTaskColumn({ id: id, title,goalId:goalId??undefined }));
    setTaskColumns(newTaskColumns);
  }

  function onDragStart(event: DragStartEvent) {
    beforeDrag.current = tasks;
    if (event.active.data.current?.type === "TaskColumn") {
      setActiveTaskColumn(event.active.data.current.taskColumn);
      return;
    }

    if (event.active.data.current?.type === "Task") {
      setActiveTask(event.active.data.current.task);
      return;
    }
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveTaskColumn(null);
    setActiveTask(null);

    const { active, over } = event;
    if (!over) { setTasks(beforeDrag.current); return; }

    if (active.data.current?.type === 'Task') {
      const moved = tasks.find(task => task.id === active.id);
      if (moved) persist(updateTask(moved).then(()=>updateTaskOrder(tasks.map(task => task.id),goalId)));
      return;
    }

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const isActiveATaskColumn = active.data.current?.type === "TaskColumn";
    if (!isActiveATaskColumn) return;

    // console.log("DRAG END");

    setTaskColumns((taskColumn) => {
      const activeTaskColumnIndex = taskColumn.findIndex(
        (col) => col.id === activeId
      );

      const overTaskColumnIndex = taskColumn.findIndex(
        (col) => col.id === overId
      );
      if (activeTaskColumnIndex < 0 || overTaskColumnIndex < 0) return taskColumn;
      const newTaskColumns = arrayMove(
        taskColumn,
        activeTaskColumnIndex,
        overTaskColumnIndex
      );

      persist(updateKanbanBoardOrder(newTaskColumns,goalId));

      return newTaskColumns;
    });
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const isActiveATask = active.data.current?.type === "Task";
    const isOverATask = over.data.current?.type === "Task";

    if (!isActiveATask) return;

    // Im dropping a Task over another Task
    if (isActiveATask && isOverATask) {
      setTasks((tasks) => {
        const activeIndex = tasks.findIndex((t) => t.id === activeId);
        const overIndex = tasks.findIndex((t) => t.id === overId);
        if (activeIndex < 0 || overIndex < 0) return tasks;

        if (tasks[activeIndex].taskColumnId != tasks[overIndex].taskColumnId) {
          const next = tasks.map((task, index) => index === activeIndex ? { ...task, taskColumnId: tasks[overIndex].taskColumnId } : task);
          return arrayMove(next, activeIndex, overIndex);
        }

        return arrayMove(tasks, activeIndex, overIndex);
      });
    }

    const isOverATaskColumn = over.data.current?.type === "TaskColumn";

    // drop a Task over a taskColumn
    if (isActiveATask && isOverATaskColumn) {
      setTasks((tasks) => {
        const activeIndex = tasks.findIndex((t) => t.id === activeId);
        if (activeIndex < 0) return tasks;
        return tasks.map((task, index) => index === activeIndex ? { ...task, taskColumnId: overId.toString() } : task);
      });
    }
  }
}

export default KanbanBoard;
