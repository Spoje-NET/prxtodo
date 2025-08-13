require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const axios = require('axios');

const app = express();
app.use(bodyParser.json());

const GRAPH_API_TOKEN = process.env.GRAPH_API_TOKEN;
const TODO_LIST_ID = process.env.TODO_LIST_ID;
const GRAPH_API_BASE = 'https://graph.microsoft.com/v1.0';

// Helper: Create To Do task
async function createTask(title, url) {
  try {
    const res = await axios.post(
      `${GRAPH_API_BASE}/me/todo/lists/${TODO_LIST_ID}/tasks`,
      {
        title,
        body: { content: `PR URL: ${url}`, contentType: 'text' },
        links: [{ type: 'reference', displayName: 'GitHub PR', link: url }]
      },
      {
        headers: {
          Authorization: `Bearer ${GRAPH_API_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(`Task created: ${title}`);
    return res.data;
  } catch (err) {
    console.error('Error creating task:', err.response?.data || err.message);
    throw err;
  }
}

// Helper: Find task by title
async function findTaskByTitle(title) {
  try {
    const res = await axios.get(
      `${GRAPH_API_BASE}/me/todo/lists/${TODO_LIST_ID}/tasks?$filter=title eq '${title.replace(/'/g, "''")}'`,
      {
        headers: {
          Authorization: `Bearer ${GRAPH_API_TOKEN}`
        }
      }
    );
    return res.data.value?.[0];
  } catch (err) {
    console.error('Error finding task:', err.response?.data || err.message);
    throw err;
  }
}

// Helper: Complete task
async function completeTask(taskId) {
  try {
    await axios.patch(
      `${GRAPH_API_BASE}/me/todo/lists/${TODO_LIST_ID}/tasks/${taskId}`,
      { status: 'completed' },
      {
        headers: {
          Authorization: `Bearer ${GRAPH_API_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(`Task completed: ${taskId}`);
  } catch (err) {
    console.error('Error completing task:', err.response?.data || err.message);
    throw err;
  }
}

app.post('/webhook', async (req, res) => {
  try {
    const event = req.body;
    const action = event.action;
    const pr = event.pull_request;
    if (!pr) {
      console.log('No pull_request in payload');
      return res.status(400).send('Invalid payload');
    }
    const title = pr.title;
    const url = pr.html_url;
    console.log(`Received PR event: ${action} - ${title}`);

    if (action === 'opened') {
      await createTask(title, url);
    } else if (action === 'closed') {
      const task = await findTaskByTitle(title);
      if (task) {
        await completeTask(task.id);
      } else {
        console.log('Task not found for closing');
      }
    }
    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook error:', err.message);
    res.status(500).send('Error processing webhook');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
