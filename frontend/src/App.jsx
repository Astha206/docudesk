

import { useEffect,useState } from "react";

const API = "http://localhost:3000";

export default function App(){

  const [docs,setDocs] = useState([]); // Stores the currently selected invoice file (null before the user picks one) and its setter.
  const [file,setFile] = useState(null); // Stores the currently selected invoice file (null before the user picks one) and its setter.


  // Fetches the current list of documents from Express and updates the docs state safely.
  async function loadDocs(){
    const res = await fetch(`${API}/documents`)
    const data = await res.json();
    setDocs(Array.isArray(data) ? data : []);

  }
  // Runs loadDocs once when App first mounts so existing documents show immediately.
  useEffect(() => {
    loadDocs();
  },[]

  )

  // Uploads the selected invoice file to Express and refreshes the document list.
  async function handleUpload(e){
    e.preventDefault();
    if(!file) return;
    const form = new FormData();
    form.append("file",file);
    await fetch(`${API}/documents/upload`,{method : "POST",body :form});
    setFile(null);
    loadDocs();
  }



  return (
    // Main page wrapper for the DocuDesk UI.
    <div style={{ maxWidth: 800, margin: "40px auto", fontFamily: "sans-serif" }}>
      <h1>DocuDesk</h1>

      {/* Upload form wired to handleUpload so submitting doesn't reload the page. */}
      <form onSubmit={handleUpload}>
        {/* File picker; updates `file` state with the first chosen file (or null). */}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        {/* Submits the form and triggers handleUpload. */}
        <button type="submit">Upload</button>
      </form>

      {/* Renders every uploaded document from the `docs` array. */}
      <ul>
        {docs.map((d) => (
          // `key` helps React track each row across re-renders.
          <li key={d.id}>
            <strong>{d.originalName}</strong> — {d.status}
          </li>
        ))}
      </ul>
    </div>
  );
}





